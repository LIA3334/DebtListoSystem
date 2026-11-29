const db = require("../config/db");
const f = require("./finance");
const rows = async (c, s, p = []) => (await c.execute(s, p))[0];
async function tx(fn) {
  const c = await db.getConnection();
  try {
    await c.query("SET TRANSACTION ISOLATION LEVEL READ COMMITTED");
    await c.beginTransaction();
    const result = await fn(c);
    await c.commit();
    return result;
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}
const audit = (c, actor, action, id, details = {}) =>
  rows(
    c,
    "INSERT INTO audit_logs(actor_id,action,entity_id,details) VALUES(?,?,?,?)",
    [actor || null, action, String(id), JSON.stringify(details)],
  );
const notify = (c, id, key, message) =>
  rows(
    c,
    "INSERT IGNORE INTO notifications(customer_id,event_key,message) VALUES(?,?,?)",
    [id, key, message],
  );
async function settings(c, lock = false) {
  const [s] = await rows(
    c,
    "SELECT * FROM settings WHERE id=1" + (lock ? " FOR UPDATE" : ""),
  );
  if (!s) f.fail("Run database upgrade first.", 503);
  s.rates = await rows(c, "SELECT * FROM term_rates ORDER BY months");
  return s;
}
async function lockCustomer(c, id) {
  const [v] = await rows(c, "SELECT * FROM customers WHERE id=? FOR UPDATE", [
    id,
  ]);
  if (!v) f.fail("Customer not found.", 404);
  return v;
}
const balanceSQL =
  "(i.principal_cents+i.interest_cents+i.penalty_cents-i.principal_paid-i.interest_paid-i.penalty_paid)";
async function refreshDebt(c, id) {
  const [d] = await rows(c, "SELECT * FROM debts WHERE id=? FOR UPDATE", [id]);
  if (!d || !["active", "completed"].includes(d.status)) return;
  const [r] = await rows(
    c,
    `SELECT COALESCE(SUM(${balanceSQL}),0) balance FROM installments i WHERE debt_id=?`,
    [id],
  );
  const state = Number(r.balance) === 0 ? "completed" : "active";
  if (state !== d.status) {
    await rows(c, "UPDATE debts SET status=? WHERE id=?", [state, id]);
    if (state === "completed")
      await notify(
        c,
        d.customer_id,
        "completed:" + id + ":" + Date.now(),
        `Debt #${id} is fully settled.`,
      );
  }
}
async function refreshCustomer(c, id, now = f.today()) {
  await lockCustomer(c, id);
  const s = await settings(c);
  const list = await rows(
    c,
    "SELECT i.*,d.customer_id,d.penalty_mode,d.penalty_value,d.grace_days,d.penalty_cap_cents FROM installments i JOIN debts d ON d.id=i.debt_id WHERE d.customer_id=? AND d.status='active' ORDER BY i.due_date,i.id FOR UPDATE",
    [id],
  );
  for (const i of list) {
    if (f.remaining(i) <= 0) continue;
    const p = f.penalty(i, i, now);
    if (p !== null) {
      await rows(
        c,
        "UPDATE installments SET penalty_cents=?,penalty_assessed=TRUE WHERE id=?",
        [p, i.id],
      );
      if (p) {
        await audit(c, null, "penalty_assessed", i.id, { amount_cents: p });
        await notify(
          c,
          id,
          "penalty:" + i.id,
          `Late penalty applied to debt #${i.debt_id}, installment ${i.number}.`,
        );
      }
    }
    const days = Math.round(
      (Date.parse(i.due_date) - Date.parse(now)) / 86400000,
    );
    if (days < 0)
      await notify(
        c,
        id,
        "overdue:" + i.id,
        `Debt #${i.debt_id}, installment ${i.number} is overdue.`,
      );
    else if (
      days === 0 ||
      s.reminder_days.split(",").map(Number).includes(days)
    )
      await notify(
        c,
        id,
        `reminder:${i.id}:${days}`,
        `Debt #${i.debt_id}, installment ${i.number} ${days === 0 ? "is due today" : `is due in ${days} day(s)`}.`,
      );
  }
}
async function refreshAll(customerId) {
  if (customerId) return tx((c) => refreshCustomer(c, customerId));
  const ids = await rows(
    db,
    "SELECT DISTINCT customer_id FROM debts WHERE status='active'",
  );
  for (const { customer_id } of ids)
    await tx((c) => refreshCustomer(c, customer_id));
}
module.exports = {
  db,
  rows,
  tx,
  audit,
  notify,
  settings,
  lockCustomer,
  balanceSQL,
  refreshDebt,
  refreshCustomer,
  refreshAll,
};
