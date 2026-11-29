const { test } = require("node:test");
const assert = require("node:assert/strict");
const f = require("../src/services/finance");
const base = {
  id: 1,
  debt_id: 1,
  number: 1,
  due_date: "2026-12-29",
  released_date: "2026-11-29",
  principal_cents: 10000,
  interest_cents: 500,
  penalty_cents: 0,
  principal_paid: 0,
  interest_paid: 0,
  penalty_paid: 0,
  last_paid_date: null,
  penalty_assessed: false,
};
const fixed = {
  penalty_mode: "fixed",
  penalty_value: 2500,
  grace_days: 2,
  penalty_cap_cents: 2000,
};
test("peso conversion is exact and rejects malformed or excessive precision", () => {
  assert.equal(f.cents("1000.01"), 100001);
  assert.equal(f.cents("0.01"), 1);
  assert.equal(f.cents("0", 0), 0);
  for (const x of ["0", "1.001", "1e3", "-1", "NaN", "", null, "10.", " 1"])
    assert.throws(() => f.cents(x));
});
test("all five sample flat term rates are correct", () => {
  for (const [m, r] of [
    [1, 200],
    [3, 500],
    [6, 1000],
    [9, 1500],
    [12, 2000],
  ]) {
    const q = f.quote(120000, m, r, 100000, "2026-11-29");
    assert.equal(q.interest_cents, (120000 * r) / 10000);
    assert.equal(q.total_cents, q.principal_cents + q.interest_cents);
    assert.equal(q.schedule.length, m);
    assert.equal(
      q.schedule.reduce((a, i) => a + i.principal_cents, 0),
      120000,
    );
  }
});
test("minimum amount boundary and configurable threshold apply to combined principal", () => {
  for (const p of [1, 99999, 100000]) {
    assert.equal(f.quote(p, 1, 200, 100000, "2026-11-29").months, 1);
    assert.throws(() => f.quote(p, 3, 500, 100000, "2026-11-29"), /minimum/);
  }
  assert.equal(f.quote(60000 + 40001, 3, 500, 100000, "2026-11-29").months, 3);
  assert.throws(() => f.quote(150000, 3, 500, 200000, "2026-11-29"));
  assert.equal(f.quote(150000, 3, 500, 100000, "2026-11-29").months, 3);
});
test("invalid terms and negative/over-limit rates rejected", () => {
  for (const m of [0, 2, 4, 13])
    assert.throws(() => f.quote(200000, m, 500, 100000, "2026-11-29"));
  assert.throws(() => f.quote(200000, 3, -1, 100000, "2026-11-29"));
  assert.throws(() => f.quote(200000, 3, 10001, 100000, "2026-11-29"));
});
test("cent rounding preserves principal and interest with installments differing by at most one cent", () => {
  for (const m of f.terms) {
    for (const p of [100001, 102003, 123457, 999999999]) {
      const q = f.quote(p, m, 733, 100000, "2026-01-31");
      const s = q.schedule;
      assert.equal(
        s.reduce((a, i) => a + i.principal_cents, 0),
        p,
      );
      assert.equal(
        s.reduce((a, i) => a + i.interest_cents, 0),
        q.interest_cents,
      );
      const amounts = s.map((i) => i.principal_cents + i.interest_cents);
      assert.ok(Math.max(...amounts) - Math.min(...amounts) <= 1);
      assert.equal(
        amounts.reduce((a, b) => a + b, 0),
        q.total_cents,
      );
    }
  }
});
test("month-end, leap-year and year rollover preserve anchor day", () => {
  assert.equal(f.addMonths("2024-01-31", 1), "2024-02-29");
  assert.equal(f.addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(f.addMonths("2026-01-31", 2), "2026-03-31");
  assert.equal(f.addMonths("2026-12-31", 1), "2027-01-31");
  assert.throws(() => f.date("2026-02-30"));
});
test("penalty waits through grace period, applies once and respects cap", () => {
  assert.equal(f.penalty(base, fixed, "2026-12-31"), null);
  assert.equal(f.penalty(base, fixed, "2027-01-01"), 2000);
  assert.equal(
    f.penalty(
      { ...base, penalty_assessed: true, penalty_cents: 2000 },
      fixed,
      "2027-03-01",
    ),
    null,
  );
  assert.equal(
    f.penalty(
      { ...base, principal_paid: 10000, interest_paid: 500 },
      fixed,
      "2027-03-01",
    ),
    null,
  );
});
test("percentage penalty is flat against original scheduled installment and zero cap disables it", () => {
  assert.equal(
    f.penalty(
      base,
      { ...fixed, penalty_mode: "percent", penalty_value: 1000 },
      "2027-01-01",
    ),
    1050,
  );
  assert.equal(
    f.penalty(base, { ...fixed, penalty_cap_cents: 0 }, "2027-01-01"),
    0,
  );
});
test("all six installment statuses including partially paid overdue", () => {
  assert.equal(f.status(base, "2026-12-28"), "Upcoming");
  assert.equal(f.status(base, "2026-12-29"), "Pending");
  assert.equal(
    f.status({ ...base, principal_paid: 1 }, "2026-12-29"),
    "Partially Paid",
  );
  assert.equal(
    f.status({ ...base, principal_paid: 1 }, "2026-12-30"),
    "Overdue",
  );
  assert.equal(
    f.status(
      {
        ...base,
        principal_paid: 10000,
        interest_paid: 500,
        last_paid_date: "2026-12-28",
      },
      "2026-12-29",
    ),
    "Paid in Advance",
  );
  assert.equal(
    f.status(
      {
        ...base,
        principal_paid: 10000,
        interest_paid: 500,
        last_paid_date: "2026-12-29",
      },
      "2026-12-30",
    ),
    "Paid",
  );
});
test("allocation applies penalty, then interest, then principal, never overallocates", () => {
  const i = { ...base, penalty_cents: 2000 };
  assert.deepEqual(f.allocate(i, 3000), {
    penalty_cents: 2000,
    interest_cents: 500,
    principal_cents: 500,
    used: 3000,
  });
  assert.deepEqual(f.allocate(i, 20000), {
    penalty_cents: 2000,
    interest_cents: 500,
    principal_cents: 10000,
    used: 12500,
  });
});
test("payment planner handles partial, advance and full settlement across debts", () => {
  const i2 = { ...base, id: 2, debt_id: 2, due_date: "2027-01-29" };
  const all = [i2, base];
  const partial = f.planPayment(all, [1], 1000, "2026-12-01", 10500, "partial");
  assert.equal(partial[0].principal_cents, 500);
  const advance = f.planPayment(
    all,
    [2, 1],
    21000,
    "2026-12-01",
    21000,
    "full",
  );
  assert.equal(advance.length, 2);
  assert.equal(advance[0].installment.id, 1);
  assert.equal(
    advance.reduce((s, a) => s + a.used, 0),
    21000,
  );
});
test("payment planner rejects skipping earlier debt, stale amounts, duplicates, invalid dates and overpayment", () => {
  const all = [base, { ...base, id: 2, due_date: "2027-01-29" }];
  const call = (
    ids,
    amount,
    expected = 10500,
    mode = "full",
    day = "2026-12-01",
  ) => f.planPayment(all, ids, amount, day, expected, mode);
  assert.throws(() => call([2], 10500), /earlier/);
  assert.throws(() => call([1, 1], 10500), /unique/);
  assert.throws(() => call([1], 10500, 10000), /changed/);
  assert.throws(() => call([1], 10501), /match/);
  assert.throws(() => call([1], 1000), /match/);
  assert.throws(() => call([1], 10500, 10500, "full", "2026-11-01"), /precede/);
  assert.throws(() => call([1, 2], 1000, 21000, "partial"), /final/);
  assert.throws(() => call([3], 10500), /invalid/);
});
test("settled installments and previously recorded dates cannot be repaid or backdated", () => {
  const paid = {
    ...base,
    principal_paid: 10000,
    interest_paid: 500,
    last_paid_date: "2026-12-01",
  };
  assert.throws(() =>
    f.planPayment([paid], [1], 1, "2026-12-02", 1, "partial"),
  );
  assert.throws(
    () =>
      f.planPayment(
        [{ ...base, principal_paid: 100, last_paid_date: "2026-12-10" }],
        [1],
        10400,
        "2026-12-09",
        10400,
        "full",
      ),
    /precede/,
  );
});
