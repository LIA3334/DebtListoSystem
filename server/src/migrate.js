// Run with the old application stopped, after database/upgrade.sql.
require("dotenv").config();
const { db, rows, tx, audit } = require("./services/store");
const f = require("./services/finance");
const money = (v) => {
  const [a, b = ""] = String(v).split(".");
  const n = Number(a) * 100 + Number(b.padEnd(2, "0"));
  if (!Number.isSafeInteger(n) || n <= 0) throw Error("Invalid legacy amount");
  return n;
};
async function migrate() {
  await tx(async (c) => {
    await rows(c, "SELECT id FROM settings WHERE id=1 FOR UPDATE");
    if (
      (await rows(c, "SELECT name FROM migration_log WHERE name='legacy-v2'"))
        .length
    ) {
      console.log("Legacy migration already completed.");
      return;
    }
    if ((await rows(c, "SELECT id FROM debts LIMIT 1")).length)
      throw Error(
        "New debts already exist. Migration requires empty new ledger.",
      );
    const customers = await rows(
      c,
      "SELECT id FROM customers ORDER BY id FOR UPDATE",
    );
    for (const { id } of customers) {
      const credits = await rows(
        c,
        "SELECT * FROM credit_transactions WHERE customer_id=? ORDER BY purchase_date,id",
        [id],
      );
      const payments = await rows(
        c,
        "SELECT * FROM payments WHERE customer_id=? ORDER BY payment_date,id",
        [id],
      );
      const total = credits.reduce((a, x) => a + money(x.total_amount), 0),
        paid = payments.reduce((a, x) => a + money(x.amount), 0);
      if (paid > total)
        throw Error(
          `Customer #${id} has legacy overpayment. Reconcile original records before migration.`,
        );
      const schedule = [];
      for (const cr of credits) {
        const principal = money(cr.total_amount);
        const d = await rows(
          c,
          "INSERT INTO debts(customer_id,kind,description,principal_cents,interest_cents,months,rate_bps,threshold_cents,penalty_mode,penalty_value,grace_days,penalty_cap_cents,status,proposed_date,released_date,legacy_credit_id) VALUES(?,'legacy',?,?,0,1,0,0,'fixed',0,0,0,'active',?,?,?)",
          [
            id,
            String(cr.items_purchased).slice(0, 500),
            principal,
            cr.purchase_date,
            cr.purchase_date,
            cr.id,
          ],
        );
        const i = await rows(
          c,
          "INSERT INTO installments(debt_id,number,due_date,principal_cents,interest_cents,penalty_assessed) VALUES(?,1,?,?,0,TRUE)",
          [d.insertId, cr.purchase_date, principal],
        );
        schedule.push({
          id: i.insertId,
          debt_id: d.insertId,
          principal,
          paid: 0,
        });
      }
      for (const p of payments) {
        let left = money(p.amount);
        const v = await rows(
          c,
          "INSERT INTO payment_transactions(reference,request_key,customer_id,amount_cents,payment_date,method,notes,legacy_payment_id) VALUES(?,?,?,?,?,'Legacy',?,?)",
          [
            "LEGACY-" + p.id,
            "legacy-" + p.id,
            id,
            left,
            p.payment_date,
            String(p.notes || "").slice(0, 500),
            p.id,
          ],
        );
        for (const i of schedule) {
          const amount = Math.min(left, i.principal - i.paid);
          if (!amount) continue;
          await rows(
            c,
            "INSERT INTO payment_allocations(payment_id,installment_id,principal_cents,interest_cents,penalty_cents) VALUES(?,?,?,0,0)",
            [v.insertId, i.id, amount],
          );
          await rows(
            c,
            "UPDATE installments SET principal_paid=principal_paid+?,last_paid_date=? WHERE id=?",
            [amount, p.payment_date, i.id],
          );
          i.paid += amount;
          left -= amount;
          if (!left) break;
        }
        if (left) throw Error("Legacy allocation mismatch");
      }
      for (const i of schedule)
        if (i.paid === i.principal)
          await rows(c, "UPDATE debts SET status='completed' WHERE id=?", [
            i.debt_id,
          ]);
      const [check] = await rows(
        c,
        "SELECT COALESCE(SUM(principal_cents-principal_paid),0) balance FROM installments i JOIN debts d ON d.id=i.debt_id WHERE d.customer_id=?".replace(
          "SUM(principal_cents-principal_paid)",
          "SUM(i.principal_cents-i.principal_paid)",
        ),
        [id],
      );
      if (Number(check.balance) !== total - paid)
        throw Error("Legacy reconciliation failed");
    }
    await rows(c, "INSERT INTO migration_log(name) VALUES('legacy-v2')");
    await audit(c, null, "legacy_import", "legacy-v2", {
      customers: customers.length,
      allocation: "FIFO by credit date; original tables preserved",
    });
    console.log("Migration completed and balances reconciled.");
  });
}
if (require.main === module) migrate()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => db.end());

module.exports = migrate;
