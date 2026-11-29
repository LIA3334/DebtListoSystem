# DebtListo 2.1 - Admin customer photos

This incremental patch is for the DebtListo 2.1 project (the version with customer and product image uploads). Stop the frontend and backend and back up the project. Extract the patch into the folder containing client, server and database, replacing the four listed source/test files. Keep your .env and installed dependencies. No new database migration or package is required if upgrade_2_1.sql was already applied.

- client/src/App.jsx: customer directory avatars and larger profile overview photo.
- client/src/components/Images.jsx: URL for admin customer photos, using existing placeholder and image version support.
- server/src/routes/system.js: customer directory includes photo_version; GET /api/customers/:id/photo is authenticated and admin-only, with validated ID and parameterized query. Missing photo returns 404. The photo remains customer-managed.
- server/test/live-smoke.js: adds checks for admin access, customer and anonymous denial, photo removal, metadata, and re-upload. Only run on a disposable database as described in the existing README.

Restart both servers using npm run dev in their respective directories. As a customer, save a profile photo in My account. As an admin, open Customers, click Refresh if already signed in, and click Profile for that customer. The photo should be visible in the list and profile dialog. Customers without photos show the default avatar. Replace or remove the photo in the customer portal and refresh the admin view to verify.

Verification in this environment: all 23 existing unit tests passed; modified backend and JSX source syntax checks passed. The new live integration assertions were added but not executed against a running MySQL instance or browser.
