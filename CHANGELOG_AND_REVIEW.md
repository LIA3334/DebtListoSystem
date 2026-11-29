# DebtListo 2 — source review and implementation notes

## Original source findings

The uploaded project contained a React/Vite client, an Axios service, Express routes, MySQL schema and README. The original four tables were `customers`, `users`, `credit_transactions`, and `payments`; original balances were customer-wide SUM(credits)-SUM(payments). No installment-to-payment relationship or borrowing lifecycle existed. The original `App.jsx` was a single large component with customer/account/credit/payment screens. Passwords were bcrypt-hashed, SQL queries generally parameterized, and roles enforced on many routes. These foundations were worth retaining. The original payment creation used a customer row lock and a floating-point tolerance, but payment edits locked the payment row rather than serializing all customer financial operations. Credit edits/deletes could race payments. Payment deletions permanently removed history. The customer status/role in an issued JWT could remain valid after account deactivation because the authentication middleware did not check live user status. The frontend stored bearer tokens in localStorage. The original sample environment contained a database credential and default admin password. The original dashboard derived only aggregate credit/paid/balance information; there were no schedule, inventory, rate, penalty, notification, receipt or audit entities.

## Retained / changed / removed

- Retained original stack, customer registration with approval, customer profiles, admin/customer roles, bcrypt password hashes, original four tables and their records, parameterized MySQL operations, Vite/React/Axios, and existing dependency lockfiles.
- Replaced the mutable credit/payment CRUD with a request → approval → release → installments → payment → completion lifecycle. Added server-calculated, versioned quotes, exact centavo math, rate/penalty/threshold snapshots, stock movements, receipts, auditable reversals, and per-installment allocations.
- Added configurable threshold/rates, one-time penalties with grace/cap, reminders, credit limits, product catalog, customer portal, reporting, CSV/print, receipt history, and account/password management.
- Replaced client bearer-token storage with server-side expiring sessions and HttpOnly cookies; deactivation invalidates existing sessions. Added role enforcement, strict origin/JSON writes, schema constraints, customer row locks, atomic transactions, idempotency keys, unique references, input validation, login rate limiting, error responses and audit events.
- Removed unsafe financial record deletion/editing, obsolete routes and unused legacy UI. The original ZIP is unchanged. No dummy dashboard values, online payment API or seed demo transactions in production code.

## Design decisions needing owner review

1. Existing transactions have no due dates or payment allocations. Migration uses the original purchase date as a synthetic due date, allocates payments FIFO, preserves source tables, and aborts for overpayment. Confirm this reconstruction policy with the project owner before applying to real data.
2. Agreements are locked from request submission, including pending requests; the first due date is one month after actual release. No stock reservation before release. Credit limits include interest and approved/unreleased obligations.
3. Penalty is one-time per installment, percentage uses the scheduled principal plus interest; default disabled until configured. Grace postpones penalty, not overdue classification. Waivers reduce unpaid assessed penalty and prevent reapplication. Late-recorded backdated receipts require admin review of penalties.
4. Payment allocation is earliest outstanding first across debts, then penalty → interest → principal. The last selected installment can be partial. Payment confirmation and reversal preserve transaction/audit history; no direct changes to released contracts or imported legacy payment reversals. Unique active provider references and idempotency keys guard duplicate submissions, but separate cash receipts still require manual verification.
5. Receipts print/save PDF through browser. Reports and dashboards aggregate returned database rows for small-store scale; audit/notification views are bounded. Admin is the authorized role for all adjustments, without additional approval hierarchy.

## Verification

- 13/13 finance unit tests passed on Node.js 22.16.0.
- All server JavaScript source syntax and React JSX source parsing passed.
- npm dependency download was blocked by DNS (`registry.npmjs.org` could not be resolved), and MySQL Server was unavailable. No running integration, SQL execution, build or browser rendering was verified. The live smoke script and manual QA instructions are provided in README. No actual legacy database dump was supplied, so migration verification must use a backed-up copy locally.
