const terms = [1, 3, 6, 9, 12];
const fail = (message, status = 400) => {
  throw Object.assign(new Error(message), { status });
};
function integer(value, min = 0, max = 1e9) {
  if (
    (typeof value !== "number" && typeof value !== "string") ||
    String(value).trim() === "" ||
    !Number.isSafeInteger(Number(value)) ||
    Number(value) < min ||
    Number(value) > max
  )
    fail("Invalid numeric value.");
  return Number(value);
}
function cents(value, min = 1) {
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(String(value)))
    fail("Enter a valid peso amount with at most two decimal places.");
  const [a, b = ""] = String(value).split(".");
  return integer(Number(a) * 100 + Number(b.padEnd(2, "0")), min, 1e9);
}
function text(value, max = 500, required = false) {
  if (
    typeof value !== "string" ||
    value.trim().length > max ||
    (required && !value.trim())
  )
    fail("Invalid or missing text field.");
  return value.trim();
}
function date(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  )
    fail("Invalid date.");
  return value;
}
function today() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
function addDays(d, n) {
  const x = new Date(d + "T00:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
function addMonths(d, n) {
  const [y, m, day] = date(d).split("-").map(Number);
  const end = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(day, end)))
    .toISOString()
    .slice(0, 10);
}
function quote(principal, months, rate, threshold, start) {
  integer(principal, 1);
  integer(rate, 0, 10000);
  if (!terms.includes(months) || (principal <= threshold && months !== 1))
    fail(
      "Multi-month installments require borrowing above the configured minimum.",
    );
  const interest = Math.round((principal * rate) / 10000);
  const total = principal + interest;
  if (total < months)
    fail(
      "The borrowing amount is too small for that many non-zero installments.",
    );
  const split = (v, i) => Math.floor(v / months) + (i <= v % months ? 1 : 0);
  const schedule = Array.from({ length: months }, (_, j) => ({
    number: j + 1,
    due_date: addMonths(start, j + 1),
    principal_cents: split(total, j + 1) - split(interest, j + 1),
    interest_cents: split(interest, j + 1),
  }));
  return {
    principal_cents: principal,
    interest_cents: interest,
    total_cents: principal + interest,
    months,
    rate_bps: rate,
    schedule,
  };
}
const remaining = (i) =>
  Number(i.principal_cents) +
  Number(i.interest_cents) +
  Number(i.penalty_cents || 0) -
  Number(i.principal_paid || 0) -
  Number(i.interest_paid || 0) -
  Number(i.penalty_paid || 0);
function status(i, now = today()) {
  if (remaining(i) === 0)
    return i.last_paid_date && i.last_paid_date < i.due_date
      ? "Paid in Advance"
      : "Paid";
  if (i.due_date < now) return "Overdue";
  if (
    Number(i.principal_paid || 0) +
      Number(i.interest_paid || 0) +
      Number(i.penalty_paid || 0) >
    0
  )
    return "Partially Paid";
  return i.due_date === now ? "Pending" : "Upcoming";
}
function penalty(i, d, now = today()) {
  if (
    i.penalty_assessed ||
    remaining(i) <= 0 ||
    now <= addDays(i.due_date, Number(d.grace_days))
  )
    return null;
  const base = Number(i.principal_cents) + Number(i.interest_cents);
  const value =
    d.penalty_mode === "fixed"
      ? Number(d.penalty_value)
      : Math.round((base * Number(d.penalty_value)) / 10000);
  return Math.min(value, Number(d.penalty_cap_cents));
}
function allocate(i, amount) {
  let left = amount;
  const out = {};
  for (const k of ["penalty", "interest", "principal"]) {
    const v = Math.min(
      left,
      Number(i[k + "_cents"] || 0) - Number(i[k + "_paid"] || 0),
    );
    out[k + "_cents"] = v;
    left -= v;
  }
  return { ...out, used: amount - left };
}
function planPayment(all, selected, amount, day, expected, mode) {
  if (!selected.length || new Set(selected).size !== selected.length)
    fail("Select unique unpaid installments.");
  if (!["full", "partial"].includes(mode)) fail("Invalid payment mode.");
  const unpaid = all
    .filter((i) => remaining(i) > 0)
    .sort((a, b) => a.due_date.localeCompare(b.due_date) || a.id - b.id);
  const chosen = unpaid.filter((i) => selected.includes(i.id));
  if (chosen.length !== selected.length)
    fail(
      "Selected installment is already paid or invalid. Refresh and try again.",
      409,
    );
  if (unpaid.slice(0, chosen.length).some((i) => !selected.includes(i.id)))
    fail("Select earlier unpaid installments first.", 409);
  if (
    chosen.some(
      (i) =>
        day < i.released_date || (i.last_paid_date && day < i.last_paid_date),
    )
  )
    fail("Payment date cannot precede release or an existing payment.");
  const sum = chosen.reduce((a, i) => a + remaining(i), 0);
  if (sum !== expected)
    fail("Selected balance changed. Refresh and reconfirm the payment.", 409);
  if (amount > sum || (mode === "full" && amount !== sum))
    fail("Payment does not match the selected outstanding balance.", 409);
  if (amount <= sum - remaining(chosen.at(-1)))
    fail(
      "Amount must reach the final selected installment. Select fewer installments.",
    );
  let left = amount;
  const allocations = chosen.map((i) => {
    const a = allocate(i, left);
    left -= a.used;
    return { installment: i, ...a };
  });
  if (left !== 0) throw Error("Allocation mismatch");
  return allocations;
}
module.exports = {
  terms,
  fail,
  integer,
  cents,
  text,
  date,
  today,
  addDays,
  addMonths,
  quote,
  remaining,
  status,
  penalty,
  allocate,
  planPayment,
};
