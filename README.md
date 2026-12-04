> **Admin profile photo update:** Existing installations must execute `database/upgrade_admin_photos.sql` before starting the updated server. Fresh installations already include the table in `database/upgrade.sql`. See [UPDATE_ADMIN_PHOTOS.md](UPDATE_ADMIN_PHOTOS.md).

> **DebtListo 2.1 update:** Existing 2.0 installations must apply `database/upgrade_2_1.sql` first. See [UPDATE_2_1.md](UPDATE_2_1.md) for the non-destructive upgrade, new features and verification instructions.

# DebtListo 2 — Debt and Installment Management System

The upgraded version of the supplied DebtListo project. It retains React 18, Vite, Tailwind CSS, Axios, Lucide, Node.js, Express 4, MySQL2, MySQL and bcryptjs. No payment gateway, SMS service, cloud account or paid dependency is required.

## 1. Quick start (Windows 11 / VS Code)

Requirements: Node.js 22 LTS (Node 18+ with built-in fetch, but 22 recommended), npm, MySQL Server 8.0.16+ (prefer MySQL 8.4 LTS), MySQL Workbench, VS Code and a current browser. MySQL Workbench is a client; ensure MySQL Server is installed and running. Use the original database name `debtlisto_db` or edit both SQL scripts and DB_NAME consistently if creating a disposable database.

1. Extract the ZIP. Open the inner `debtlisto` folder in VS Code. Keep the old project and database backup until migration has been validated.
2. In MySQL Workbench connect to your local server. For a NEW database, open `database/debtlisto_db.sql` and execute all statements. For an existing DebtListo database, STOP the old server and back up the existing schema and data first (see below). Then execute `database/upgrade.sql`. This creates the additional tables; it does not drop or overwrite existing tables. For a new database, execute both files in that order.
3. Open a VS Code PowerShell terminal and enter:

```powershell
cd server
npm ci
Copy-Item .env.example .env
```

Edit `server/.env` with your actual local MySQL credentials. Example (choose your own strong password, do not commit `.env`):

```env
PORT=5000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=debtlisto_db
ADMIN_USERNAME=admin
ADMIN_PASSWORD=your_own_strong_password
CLIENT_URL=http://localhost:5173
COOKIE_SECURE=false
```

For normal use create a dedicated database user rather than root; grant SELECT, INSERT, UPDATE, DELETE on the DebtListo database only. Schema installation needs a separate account with DDL permissions. `.env` values are not bundled. JWT_SECRET is no longer used: the server stores hashes of opaque session tokens and uses HttpOnly cookies instead. The original environment example contained a real-looking DB credential: rotate it if it was ever used and remove it from Git history as appropriate.

4. In the same terminal:

```powershell
npm run migrate
npm run seed-admin
npm test
npm run dev
```

Run migration even on a new empty DB. Seed creates the admin only if the username does not already exist; for an existing admin, use the existing password, not a new env value. A duplicate customer username is rejected. Visit `http://localhost:5000/api/health` — it should return `{"status":"ok","database":"connected"}`. If not, check database service, credentials, SQL scripts and migration.

5. Open a **second** terminal in VS Code (root of debtlisto):

```powershell
cd client
npm ci
npm run dev
```

Open **http://localhost:5173**. Use localhost consistently (do not mix 127.0.0.1 and localhost; cookie origin matters). If you change the Vite origin/port, update CLIENT_URL and restart the backend. If API port differs, copy client/.env.example to client/.env, edit VITE_API_URL, restart Vite. `npm run build` produces the frontend `dist/` directory when dependencies are installed. To serve that build using Express, set `VITE_API_URL=/api` before building, set `CLIENT_URL=http://localhost:5000` for the backend, run `npm start` in server and open that URL. Use HTTPS with `COOKIE_SECURE=true` for a deployment; do not expose the demonstration configuration publicly.

## 2. Demonstration workflow

1. Register a customer. Sign in as admin and activate the account under Accounts. Admins can also create customer profiles without login accounts and submit requests on their behalf.
2. In Settings configure rates, the minimum amount, fixed/percentage penalty, grace period, cap and reminders. Defaults are 1mo 2%, 3mo 5%, 6mo 10%, 9mo 15%, 12mo 20%, multi-month threshold PHP 1,000, zero penalty (disabled), 7/3/1-day reminders. Enable a penalty by setting both an amount/rate and a positive cap.
3. Add products and stock in Products & stock. Product borrowing supports multiple items, with quantities and server-verified prices.
4. Customer or admin chooses New borrowing; PHP 1,000 and below only permits 1 month, PHP 1,000.01 or above permits all five terms at the default threshold. Preview and submit the agreement. The backend recalculates the quote and rejects stale rates, product prices or invalid terms. The quote shows projected dates assuming today's release.
5. Admin opens the request, checks the customer's obligations, limit and overdue count, then approves or rejects with a reason. Once goods/cash are physically released, select Release & generate schedule. The actual release date anchors the first due date one month later. Inventory is deducted atomically only at release, not at approval; approval is not a stock reservation. An unreleased approval can be rejected. Released debt terms are immutable.
6. In Installments use Mark as paid or Record payment. Select a customer and check one or more installments. Earlier unpaid installments are included automatically, across all the customer's debts. Choose full or partial payment, actual receipt date, method, reference and notes. Full settlement selects all unpaid installments. Confirm only after verifying funds in the real world. Noncash methods require a reference. No online payment is initiated.
7. Review the receipt in Payment history. Print or save as PDF through the browser. To correct a confirmed payment, reverse it with a reason; balances reopen and the transaction/audit record remains. Historical imported payments cannot be reversed from the UI.
8. Use Reports for daily/weekly/monthly/yearly collection summaries, receivables, earnings and debt history. Filter by dates/customer/type, search, sort, print or export CSV. Use the dashboard's real data chart and summary cards. Notifications are created in-system on request decisions, releases, payment confirmations, overdue events, penalties and settlement.

## 3. Financial policy and calculations

Money is stored in integer centavos (BIGINT), with rates in basis points (100 bps = 1%). New principals and individual payment amounts are capped at PHP 10,000,000 for safe integer arithmetic. Rates are bounded 0–100%; rounding is half-up at the centavo. `interest = round(principal_cents × rate_bps / 10000)` and `total = principal + interest`. Total is split into equal installments with any centavo remainder distributed to the earliest installments; principal and interest are reconciled exactly. Month-end dates clamp to the last valid calendar day without losing the original anchor day in later months. Date-only business rules use Asia/Manila.

The principal threshold is inclusive: at or below the configured amount, only one month. Terms and penalty policy are captured at request submission, not re-read at release. Pending requests keep their quote too; reject and submit a new request if terms need changing. Existing legacy debts have no interest or penalties. Credit limit means maximum outstanding active payable plus approved/unreleased payable including interest, not simply principal; null means unlimited. Pending applications do not consume the limit until approved. Penalties may later push outstanding above the limit and block subsequent approvals.

Statuses: Upcoming before due date; Pending on due date; Partially Paid for an unpaid remainder before/on due date; Overdue after due date even if partially paid; Paid or Paid in Advance when all principal, interest and penalty are settled (using final actual payment date). Debt is completed only when all installments have zero outstanding. A one-time penalty is assessed after due date + grace days on an unpaid installment; fixed amount or percentage of the original scheduled amount, capped. A cap of zero disables penalties. Only assessed unpaid penalties can be reduced/waived, not increased; reason and audit required. Maintenance runs each minute while server is running and refreshes on ledger reads. Reminders are generated for configured days remaining, due today, or overdue once, with deduplicated event keys. If the server is offline on a reminder day, that specific reminder may be missed; overdue/penalty catch-up occurs at next start. If actual payment was received on time but entered late, review and waive any inappropriate assessed penalty before recording the backdated payment. Payment date cannot be future, earlier than release, or earlier than existing payment on selected installments. Penalty assessment follows posted ledger at processing time, not reconstructed historical receipt timing.

Allocation order is oldest installment first, then penalty, interest and principal within each installment. Partial payments may partially settle only the last selected installment. A stale selection is rejected, rather than silently recording a different allocation. Idempotency keys + request hashes prevent retry duplication; unique active noncash references prevent recording the same transfer twice. Cash lacks a provider reference; two separately confirmed identical cash transactions can be legitimate, so verify the receipt before recording another payment. Reversals keep original allocations but subtract their paid amounts and exclude them from collections. A corrected payment may reuse a reversed external reference. An immutable debt cannot be deleted or retroactively edited; the approved terms, audit trail and release are preserved.

## 4. Database migration and recovery

### Existing database

* Stop both old and new application servers. Do not run the old application after upgrade; it writes to the archived tables.
* Back up before running any SQL. In MySQL Workbench: Server > Data Export > select `debtlisto_db` > Dump Structure and Data > Export to Self-Contained File > Start Export. Save outside the Git repo. Alternatively run from a terminal with mysql tools on PATH: `mysqldump -u root -p --single-transaction --routines --triggers --result-file=debtlisto_backup.sql debtlisto_db`. `--result-file` avoids Windows PowerShell redirection encoding issues.
* Run `database/upgrade.sql` and `npm run migrate`. The importer runs in a single transaction and checks each customer's new outstanding balance against original credit minus payments. It keeps the four original tables, old IDs, usernames/password hashes and dates. Each old credit becomes a one-installment legacy debt with its purchase date as the synthetic due date (the old database had no agreed due date). Historical payments are allocated oldest-credit-first; original individual allocations cannot be recovered because they did not exist. Old credits may appear overdue, but no retroactive interest/penalty is invented. Descriptions/notes are shortened only in the new ledger; the full originals are retained in the legacy tables. A legacy overpayment aborts the entire import for manual reconciliation; no records are deleted. Repeat migration is a no-op once `migration_log` contains `legacy-v2`. This upgrade is intended from the original submitted schema, not from other experimental versions.
* Reconcile customer totals, record counts, customer login and sample payments; review balances before allowing live use. Existing database contents were not supplied in the ZIP, so actual legacy records were not available for verification.
* For recovery, stop the server, create a separate empty recovery DB, and import the self-contained dump using Workbench Data Import. Test restored data before switching DB_NAME. Keep the original backup, upgraded backup and source ZIP separate. Do not use a destructive rollback without accounting for payments made after the upgrade. Take regular dated backups and test restore. Only authorized operators should access backups (they contain customer details and password hashes).

### Schema map

| Table | Purpose / relationships |
|---|---|
| customers, users | Original customer profile and optional login; users.customer_id unique FK |
| credit_transactions, payments | Original read-only historical sources after migration |
| settings, term_rates | Global threshold, penalty/reminder rules, five flat rates |
| customer_limits | One optional limit per customer |
| products | Stock, price, availability and eligibility |
| debts | Many debts per customer; agreement snapshot; optional original credit FK |
| debt_items | Many products per debt; snapshot name, quantity and unit price |
| installments | Many per debt; unique debt/number; due date, amounts, penalties, paid counters |
| payment_transactions | Customer receipt, unique reference/key, method, date, reversal fields; original payment FK optional |
| payment_allocations | Many-to-many payment/installment association, split by principal/interest/penalty |
| inventory_movements | Product movement history, optional released debt, actor |
| notifications | Customer messages, read state, unique event key |
| audit_logs | Actor/action/entity/change data and timestamp |
| sessions | Hashed session token, linked user, expiration |
| migration_log | Idempotent import marker |

## 5. Source structure

```text
debtlisto/
  client/
    src/App.jsx                 # application shell, navigation and data flow
    src/components/            # reusable UI, auth, dashboard, borrowing,
                               # payments, management and reports
    src/services/api.js         # credentialed Axios requests
    src/index.css               # responsive styles and print rules
    .env.example
    package.json / package-lock.json
  server/
    src/app.js                 # Express app, origin checks, maintenance
    src/config/db.js           # MySQL connection pool
    src/middleware/auth.js      # session lookup and role authorization
    src/middleware/router.js    # Express 4 async error handling
    src/routes/auth.js          # register/login/logout/change password
    src/routes/system.js        # protected business endpoints
    src/services/finance.js    # deterministic financial and date rules
    src/services/store.js      # transactions, locks, notifications, penalties
    src/migrate.js             # legacy migration
    src/seedAdmin.js           # initial admin
    test/finance.test.js       # 13 unit tests, no external dependencies
    test/live-smoke.js         # opt-in live API workflow test
    .env.example
    package.json / package-lock.json
  database/debtlisto_db.sql     # original schema
  database/upgrade.sql         # upgraded schema (run after original)
  README.md
  CHANGELOG_AND_REVIEW.md
```

### API overview

All routes under `/api`. Auth uses the server-issued session cookie (not a bearer token). Admin endpoints enforce authorization on the server. Customer endpoints derive customer scope from authenticated user, not supplied IDs.

| Endpoint | Access / operation |
|---|---|
| GET health | Public connectivity/migration readiness |
| POST auth/register, auth/login, auth/logout | Public, session lifecycle |
| GET auth/me; POST auth/password | Signed in |
| GET / PUT settings | Signed in / admin |
| GET products; POST products; PUT products/:id; POST products/:id/stock; GET inventory | Catalog / admin writes and history |
| GET profile; GET/POST customers; PUT customers/:id | Own profile / admin directory and edits |
| GET users; PUT users/:id/status | Admin activation and deactivation |
| POST debts/quote; GET/POST debts | Signed in, customer scoped |
| POST debts/:id/decision; POST debts/:id/release | Admin |
| GET installments; POST installments/:id/penalty | Scoped read / admin adjustment |
| GET payments; GET payments/:id | Scoped payment history and receipt |
| POST payments; POST payments/:id/reverse | Admin confirmation and reversal |
| GET notifications; POST notifications/:id/read | Scoped reads / customer own read state |
| GET audit; GET legacy | Admin audit and archived sources |

## 6. Testing

`cd server` then `npm test`: deterministic finance tests. These passed in the development environment without npm dependencies installed. To execute the live test, install dependencies, use a **disposable** MySQL database with both schema files, migrate and seed, and start the backend. The test creates persistent test records and reverses a test payment; do not run against real customer data. In a second PowerShell terminal in server:

```powershell
$env:ALLOW_LIVE_TEST="yes"
npm run test:live
Remove-Item Env:ALLOW_LIVE_TEST
```

If your test API differs, set TEST_API_URL. The integration test covers login, account activation, scope and role checks, threshold, request retry, approval/release, partial payment, idempotent payment retry, full settlement, reversal, multi-item stock deduction and logout. Default rates and threshold must be retained for this test. Follow with a manual UI test: customer A cannot see B; change rates after submitting a request; enable fixed and percent penalties; set grace/cap; in the **test database only**, adjust an unpaid installment's due date to a past day, refresh twice and verify one penalty event; waive with reason; review notifications, receipts, CSV and mobile view. Check double-click/retry and concurrent payment confirmations. Test migration against a copy of your original data before using it.

### Verification status and remaining limits

* Finance unit tests passed 13/13 and JavaScript / JSX source parsing passed in the delivery environment. npm registry DNS resolution failed here, and no MySQL executable was available. Therefore the live API integration test, actual schema execution, npm build, visual browser QA and real migration were **not** run. These must be executed locally before claiming production readiness.
* Notifications are in-app only; no email/SMS, external payments, automatic bank verification, or push notifications. Refresh or revisit the portal to fetch notifications. Scheduled maintenance requires the server to be running.
* Single store / two roles; all admins can adjust/reverse, no separate supervisor approval. Reports and tables fetch all accessible ledger rows and filter in the browser, suitable for a small academic project; for large datasets use server-side pagination and reporting aggregates. Some views cap audit history to the latest 1,000 and notifications to 200. Legacy tables remain available through the admin archive API, not a separate archive UI. No automated backup scheduler. Receipts use browser printing/PDF, not a server-generated PDF file.
* Session tokens are hashed with SHA-256, passwords bcrypt, restricted origins, cookie flags and live status checks. Use HTTPS, a restricted database user, safe backups and dependency vulnerability review before production. Login/register throttling is process-local and not persistent. CSRF protection relies on strict same-site cookies, JSON-only writes, CORS and origin checks. No public deployment security certification is implied. No real customer data or real credentials are included.

## Warm editorial UI refresh

See [UI_UPDATE.md](UI_UPDATE.md) for the latest card-based customer and product views, safe catalog removal, and upgrade instructions. No new database migration is needed for an existing v2.1 installation.
