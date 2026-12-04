# DebtListo UI refresh — installation and verification

This update is based on the supplied Debtlisto-v2-main.zip, not an older archive. React, Express, MySQL, existing authentication, photo storage, and debt/payment logic are retained.

## Upgrade your existing installation (recommended)

1. Stop the frontend and backend with Ctrl+C. Back up your project and database.
2. Extract the upgrade-only ZIP into the project directory containing `client`, `server` and `database`. Replace matching files. Keep your existing `.env` files, database, and dependencies.
3. No new SQL migration is required if your current v2 installation already has the v2.1 photo tables. No new npm dependencies were added.
4. From `server`, run `npm run dev`. From `client` in a separate terminal, run `npm run dev`.
5. Open http://localhost:5173 and refresh. Log in with your existing credentials.

For a fresh installation, follow README.md, including the v2.1 photo migration. If the packages are not installed, run `npm ci` separately in client and server. This archive does not contain your live records or environment secrets.

## Changed views

- Admin customers: responsive cards, profile photo/fallback, account status, contact/address, credit limit, outstanding balance, active/completed/overdue counts, search/status filters/sort, profile and edit actions. Summary counts are based on all customers, not the filtered subset.
- Admin products: photo cards, price, stock, credit eligibility, search/category/availability filters/sort, add/edit, stock adjustment, remove and restore. Inventory movement history is displayed as cards.
- Customer products: photo catalog with category, description, price, availability, details modal and Request on credit. The existing borrowing form opens with the chosen product and quantity 1 selected; additional items/quantities can be chosen there. The existing server-generated quote, threshold, interest and approval rules still apply. No cart or payment gateway was added.
- Shared theme: Eclipse #322216, Indian Khaki #C1AD9A, Spicy Mix #916648, Rob Roy #EEBF6D, Bud #A9ACA5 with derived shades/tints; dark brown navigation, gold active states, warm surfaces, editorial serif headings, visible focus, responsive navigation, reduced-motion support. Financial ledgers and reports keep tables where tabular comparisons are useful.

## Safe catalog removal (instead of hard delete)

Remove is a reversible availability toggle. It hides a product from the customer portal without deleting its photos, stock, debt items or inventory history. The admin can restore the product. Unreleased requests referencing an unavailable product cannot be released until it is restored (existing backend rule). The new admin-only `POST /api/products/:id/availability` requires a boolean `available` and explicit `confirm: true`; the row update and audit event are transactional. Repeat requests that do not change availability are harmless. Existing approved and released financial records are not modified by this endpoint.

## Changed files

- `client/src/components/Catalog.jsx` — reusable card views and quick view.
- `client/src/App.jsx` — connected card views, actions, navigation and inventory history.
- `client/src/components/Borrowing.jsx` — selected product initialization.
- `client/src/components/shared.jsx` — dialog accessible name.
- `client/src/index.css`, `client/index.html`, `client/tailwind.config.js` — theme and responsive styles.
- `server/src/routes/system.js` — safe catalog removal and restore API.
- `server/test/live-smoke.js` — catalog removal/restore access and integration checks.

## Verification

- Existing 23/23 Node unit tests pass (`cd server` then `npm test`).
- All 13 client JavaScript/JSX/MJS source files parsed with TypeScript transpileModule; CSS parsed with PostCSS. Backend and tests passed Node syntax checks.
- Isolated Chromium layout fixtures generated from the new card components and CSS (sample data, simplified icons, no real React runtime) passed horizontal overflow checks at 1440, 900, 390 and 320 pixels, three views x four sizes. Desktop and mobile screenshots were inspected. Fixtures are not shipped or used in production.
- Full Vite build and live React/MySQL end-to-end verification were not possible: npm registry DNS resolution failed in this environment and there is no running project database. New live smoke assertions were added but not executed.

## Local acceptance checks

- Admin customers: photos already uploaded appear; search, status and sort change results; profile and edit open correct records.
- Admin products: add/edit a photo, adjust stock, remove a product and verify it disappears from customer catalog; restore it and verify its stock and photo remain. Confirm audit records.
- Customer products: search/filter/sort, open Details, select Request on credit, verify the chosen product is selected at quantity 1; try multiple items and preview repayment. Out-of-stock products cannot be requested. Confirm an actual borrowing request reaches the administrator.
- Check existing installments, payment confirmation, receipts, reports and notifications. Check keyboard navigation, mobile menu and small-screen layout.
- Run `npm run build` in client. For a separate disposable database only, use the documented live smoke test (`ALLOW_LIVE_TEST=yes`). It creates test records; never run it on your live database.
