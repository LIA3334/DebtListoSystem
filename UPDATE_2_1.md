# DebtListo 2.1 — Profile photos, customer installment schedules, catalog photos

This is an incremental update to the previously delivered DebtListo 2.0. The existing borrowing, interest, payment, receipt, notification, stock and audit workflows are retained. No new npm dependencies are needed.

## Upgrade your working 2.0 installation (Windows / VS Code)

1. Stop both Vite and Express (`Ctrl+C` in their terminals). Make a copy of your working project folder and back up your MySQL database using MySQL Workbench Data Export (include structure and data). Keep these backups private.
2. Open MySQL Workbench, select your existing DebtListo database as the default schema (normally `debtlisto_db`), and run `database/upgrade_2_1.sql` from this update. The two `CREATE TABLE IF NOT EXISTS` statements are safe to run more than once. They do not modify or remove any existing records. Do not drop or recreate your database. Do not re-import the original database dump or seed another admin. The existing legacy migration does not need to be repeated.
3. Either extract the full 2.1 project into a new folder and copy your existing `server/.env` and, if present, `client/.env` into it, or extract the 2.1 overlay into the root of your existing `debtlisto` folder (the directory containing `client`, `server` and `database`). The overlay overwrites only the changed files. Neither archive contains `.env` credentials or node_modules. If you modified any of those source files locally after receiving 2.0, merge your changes before overwriting them.
4. If using the full archive, open a terminal in `server`, run `npm ci`, then `npm run dev`. In a second terminal in `client`, run `npm ci` and `npm run dev`. If using the overlay, your existing dependencies and .env files can be reused; just restart both servers. Use the same ports and hostnames as before (usually localhost:5000 and localhost:5173).
5. Check http://localhost:5000/api/health. It should show `status: ok`. Open http://localhost:5173, refresh, and sign in with your existing credentials. If you customized `DB_NAME`, choose that schema in Workbench before executing the new migration; the file deliberately contains no USE statement.

For a brand-new database, follow README.md (the main `upgrade.sql` now also creates the 2.1 photo tables). Run the original legacy migration/seed only for a new installation where appropriate.

## 1. Customer profile picture

- Sign in as an active customer. Open **My account**. Choose a JPEG, PNG or WebP file (2 MiB max, dimensions up to 8192 pixels), inspect its preview and click **Save profile picture**. The image appears in the customer sidebar and account page. The sidebar name/photo opens My account. It survives page reloads and new logins.
- Use Remove photo followed by Save profile picture to delete it, or Undo change before saving to discard the change.
- Customers can update and retrieve only their own profile photo. The endpoint derives identity from the session; no customer ID is accepted in the URL. Admin access to customer photos was not added.

## 2. Customer-first installments

- As admin, open **Installments**. The first view shows one row per customer with one or more active, released agreements, including the number of active plans, unpaid and overdue installments, earliest unpaid due date and outstanding balance. Pending and approved-but-not-released requests do not appear. One-month active debts are included, as they also have an installment schedule.
- Select **View installments** to open the customer's schedules, grouped by agreement. The view includes active schedules and completed history. Search/status filtering, installment-level amounts, penalties, payment dates, remaining balances and statuses remain available. Use **All active customers** to return.
- Click **Mark as paid** on an unpaid row. The verified manual payment form preselects that installment, and earlier unpaid installments if applicable, in accordance with existing payment priority. Customer selection is locked to the selected customer. Confirm the actual payment method, date and external reference where needed, then confirm. No direct status-only mutation or payment gateway was introduced.
- On success the selected customer schedule refreshes without navigating away. A payment before its due date remains **Paid in Advance**. Use Record / advance payment for partial, multi-installment or full settlement. When all plans are completed, the customer disappears from the active list; historical records remain in the customer directory, borrowing ledger and payment history.
- Customers retain their read-only My installments view and cannot confirm payments.

## 3. Product catalog images

- As admin, go to **Products & stock** and select **Add product** or **Edit**. Choose a product photo, preview it, and save. Existing photos are preserved when editing other fields unless you explicitly replace or remove them.
- Images appear beside products in the catalog, including the customer catalog and product borrowing picker. Products without images display a placeholder. Customers can only fetch photos for products they are allowed to browse. Existing product availability and credit eligibility rules are unchanged.

## Database / API changes

`customer_photos(customer_id PK/FK, mime_type, image_data MEDIUMBLOB, image_version)` and `product_photos(product_id PK/FK, mime_type, image_data MEDIUMBLOB, image_version)` store image bytes separately from financial rows. All data is backed up with MySQL; no upload folder or external service is required. Ensure MySQL `max_allowed_packet` is above 3 MB (normal defaults are sufficient).

New endpoints: authenticated customer-only GET/PUT `/api/profile/photo`; authenticated GET `/api/products/:id/photo` with existing product visibility restrictions. Admin POST `/api/products` and PUT `/api/products/:id` accept an optional `photo` data URL, `null` to remove, or an omitted field to keep the current image. Product metadata includes `photo_version`; auth responses include the customer's `photo_version`. Binary images are never included in list responses or audit records. Image updates are transactional and audited. Uploads use format/header/dimension and size checks, raster-only types, bounded JSON request bodies, and authenticated reads. Browser preview also checks that the image decodes. Backend checks are not a full image decoder or malware scanner. Images are stored as uploaded (metadata is not stripped); use non-sensitive photos. Keep deployment on HTTPS with existing secure cookie settings, and use matching site hostnames for frontend/backend so session cookies accompany image requests.

## Verification

- `cd server; npm test` runs 23 automated tests, including all 13 previous financial tests, 7 image validation/request-limit tests and 3 installment grouping tests.
- `npm run test:live` includes new photo persistence/access/visibility and product photo edit/remove checks along with the existing payment scenarios. Run it only on a disposable database as documented in README.md; it creates test records.
- Manual acceptance checks: sign in as a customer, upload/reload/replace/remove a profile photo; add/edit/remove product photos as admin and view them as a customer; verify one row per active customer; open a customer with two plans and confirm the oldest unpaid installment; verify receipt and balance, refresh, and settle the last remaining installment; confirm completed customers disappear from the active list and historical payments remain.
- The 23 automated tests and source syntax checks passed in the development environment. Live MySQL and browser end-to-end execution were not available here. Verify the three workflows locally after applying the migration. The original 2.0 archive, rather than your private local working folder/database, was used as the base.
