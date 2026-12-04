# Admin profile pictures — Warm UI update

This patch is based on DebtListo Warm UI. It enables the existing profile image editor for admins and shows the saved avatar in the sidebar. Customers retain their current editor and photos. No new npm dependencies are required.

## Apply to a working installation

1. Stop the frontend and backend. Back up the project and database.
2. Extract the upgrade-only archive into the project root (the folder containing `client`, `server`, and `database`), replacing the included source files. Preserve `.env` and any local customizations by merging if necessary.
3. In MySQL Workbench select the existing `debtlisto_db` schema (or your configured database) and execute `database/upgrade_admin_photos.sql` in full. It only creates `admin_photos` and is safe to run again. Do not reset the database. For a fresh installation, `database/upgrade.sql` already includes the new table.
4. Restart the backend (`cd server`, `npm run dev`) and frontend (`cd client`, `npm run dev`) in separate terminals.
5. Sign in as admin, open My account, choose a JPEG/PNG/WebP photo up to 2 MB, then click Save profile picture. The sidebar will update. To remove a photo, select Remove photo then Save profile picture.

## Implementation

Photos are stored as a MEDIUMBLOB keyed to `users.id` in `admin_photos`. Login and session responses select the photo version by authenticated role. The existing `/api/profile/photo` GET and PUT endpoints are authenticated and operate only on the current account; supplied target IDs are ignored. Admin updates use a transaction and lock the active admin account, with an audit entry on each save/removal. Customer photos continue to use `customer_photos`. Existing financial and product logic is unchanged.

## Verification

- Run `npm test` in `server`. All 23 existing automated tests passed during packaging.
- Check `/api/health` for database readiness, then upload, replace, remove and re-upload a photo. Refresh and sign out/in to check persistence. Sign in as a customer and check that their own photo is unchanged.
- The updated `npm run test:live` covers admin upload, replacement with a different image, re-login, removal and customer isolation. It requires a running API, MySQL, and `ALLOW_LIVE_TEST=yes`; use a disposable database only, because it modifies the admin photo and creates financial test records.
- Backend and JSX syntax checks were performed. Live MySQL/browser integration was not run in this environment.
