# DebtListo - Render deployment

DebtListo is a React/Vite, Express/Node.js and MySQL application. This deployment configuration serves the frontend and API on one HTTPS origin. Existing UI, financial rules, account workflows and image storage are retained.

## 1. Prepare GitHub

Copy this update into the existing repository root (the folder containing `client/` and `server/`), keeping your local `.env` and local database folder. Before committing, verify that no live SQL dumps, private keys or environment credentials are tracked. `server/schema/bootstrap.sql` is the only intentionally included SQL file; it contains table definitions and default policy settings, not private records. If previous commits contain secrets or real data, sanitize the history before pushing and rotate exposed credentials. An ignored file is not removed from existing Git history.

```
git remote -v
git status
git ls-files database
```

Review staged changes before `git commit` and `git push origin main`. Do not push real database exports. Do not add credentials to this README or the source code.

## 2. Create hosted MySQL (Aiven)

Render does not offer native managed MySQL; keep the existing MySQL stack with an external managed service. The Aiven free MySQL plan is suitable for a school demonstration, subject to its current plan availability and limits.

1. Open https://console.aiven.io/ and create an account/project.
2. Services > Create service > MySQL. Select a Free plan where offered and a nearby available region. Name it `debtlisto-mysql`.
3. When Running, open its Overview/Connection information. Copy Host, Port, User, Password, and Database name (usually `defaultdb`). Download the service CA certificate (`ca.pem`). Do not share the credentials.
4. Use the existing `defaultdb` or create a separate empty database via Connect > Databases. The DB_NAME variable must match the actual database name. No CREATE DATABASE privilege is needed by the application.
5. If your provider has an IP allowlist, allow the documented outbound IP ranges of your Render service and your own workstation if needed. Do not expose your home MySQL server to the Internet.

Official guide: https://aiven.io/docs/products/mysql/get-started

## 3. Create one Render Web Service

Open https://dashboard.render.com/ > New > Web Service > Git Provider. Connect your GitHub repository (`LIA3334/DebtListoSystem`) and authorize access. Select the `main` branch.

| Field | Value |
|---|---|
| Name | debtlisto-system (or another available name) |
| Runtime | Node |
| Branch | main |
| Region | Singapore if available, otherwise nearby |
| Root Directory | Leave blank (repository root) |
| Build Command | npm run build |
| Start Command | npm start |
| Instance Type | Free (for school demo) |
| Health Check Path | /api/health |

Do not create a separate Static Site, and do not select `client` or `server` as the Root Directory. Both directories are required during the build. The service automatically receives a PORT; no fixed port is required. Node 22 is pinned in `.node-version`.

## 4. Environment variables (Render dashboard)

| Key | Value |
|---|---|
| SKIP_INSTALL_DEPS | true |
| DB_HOST | Aiven Host |
| DB_PORT | Aiven Port, not necessarily 3306 |
| DB_USER | Aiven User (often avnadmin) |
| DB_PASSWORD | Aiven Password |
| DB_NAME | defaultdb or your actual selected database |
| DB_SSL_CA | Entire downloaded PEM certificate text, including BEGIN/END lines |
| ADMIN_USERNAME | Your chosen initial admin username |
| ADMIN_PASSWORD | Your own unique 12-72 byte password |
| COOKIE_SECURE | true |

Open the certificate in Notepad and copy all lines into DB_SSL_CA. Alternatively upload `ca.pem` under Render Secret Files and set DB_SSL_CA_FILE to `/etc/secrets/ca.pem` instead of DB_SSL_CA. Do not disable TLS certificate verification. Render's built-in `RENDER_EXTERNAL_URL` supplies the allowed frontend origin. No CLIENT_URL, VITE_API_URL, PORT or JWT_SECRET is required on Render. For a custom domain, set CLIENT_URL to its exact HTTPS origin.

Click Deploy Web Service. Build installs both locked dependency trees, compiles React into `client/dist`, and startup creates missing tables, applies the legacy migration marker, creates an administrator if none is active, then starts Express. Startup fails if the database or schema cannot initialize. Subsequent startups preserve existing rows, settings and admin passwords. Once successful, remove ADMIN_PASSWORD from Render's environment (save and deploy); the existing admin is retained. Keep the password in your own password manager.

Optional: use Render New > Blueprint with the included `render.yaml` rather than manually configuring the service. Fill the requested secret values; DB_NAME defaults to defaultdb and can be changed to match your database. Do not create both a Blueprint service and a separate manual service.

## 5. Verify the deployed system

Open the assigned HTTPS `*.onrender.com` address. Open the same URL with `/api/health` appended; it should return `{"status":"ok","database":"connected"}`. Sign in with the admin you created. Add fictional products and a test customer; activate the account; test borrowing, approval, release, payment, receipts and photos. Refresh the browser and verify the data persists. Test customer-only access restrictions. Use an incognito window for the other role. Never test with actual customer personal or financial records on a public demo.

If deployment fails, inspect Render Logs:
- `ENOTFOUND`, `ETIMEDOUT`, `ECONNREFUSED`: verify the provider hostname, port, service state and network rules.
- `ER_ACCESS_DENIED_ERROR`: verify DB_USER and DB_PASSWORD.
- `ER_BAD_DB_ERROR`: DB_NAME must already exist on the provider.
- TLS/CA or hostname errors: copy the correct provider certificate and original hostname; do not bypass validation.
- `Frontend build missing`: build command/root directory must match the table.
- Login 403: use the Render HTTPS URL; remove stale CLIENT_URL settings and verify the new source was deployed.
- Health 503: schema initialization/connection needs attention; check startup logs.

## 6. Existing local data

This repo does not include your local data. A fresh cloud database starts with empty business records, default interest rates, and your new admin. Your local database is not modified. Cloud photos are stored as MySQL BLOBs (not temporary Render disk files). To move existing data, create a backup, export only the intended schema/data securely from Workbench and restore into a separate empty cloud database before pointing Render to it. Remove old hard-coded `CREATE DATABASE`/`USE` statements from a copy of the export or configure the correct target schema in Workbench. Include all related tables and records, including migration_log, and exclude or clear sessions on the restored copy. Review personal data, password hashes, privileges and provider compatibility before import. Do not merge or overwrite a running ledger without testing the restore on a disposable database. For school demos, starting fresh with fictional records is safer.

## 7. Continue working locally

Existing development commands still work. Keep your local MySQL schema and environment credentials in `server/.env`. For a newly created empty local database, run `npm --prefix server run setup:db` from the root after installing server dependencies and choosing ADMIN_PASSWORD. It creates tables in the selected database, not the database itself. Use `npm --prefix server run dev` and `npm --prefix client run dev` in separate terminals. The development frontend still uses VITE_API_URL or http://localhost:5000/api. For a local single-server production-build simulation, run `npm run build` then `npm start` (without setting NODE_ENV=production/RENDER=true, using local .env) and open http://localhost:5000.

## 8. Tests and limitations

`npm test` runs 29 unit/config/schema checks. `npm run test:deploy` runs simulated Express HTTP checks (requires server dependencies, does not connect to a database). The original `server/test/live-smoke.js` requires a disposable database and will modify records including the test admin's photo; do not run it against a real ledger. Follow its ALLOW_LIVE_TEST safeguard.

The free Render service sleeps after inactivity; reminders/penalty background checks do not run while asleep. Existing request-time refresh logic updates applicable records when used again. Aiven's free storage/availability limits and Render usage limits apply. This setup is for academic/demo use, not an audited production lending platform. Keep backups and verify security before handling actual customer records.

Verification in this environment: 29 tests passed, simulated HTTP checks passed, all backend JS syntax and frontend JS/JSX parsing passed. npm registry could not be reached and the prior Windows dependency archive does not contain Linux Vite/Rollup binaries, so the full Linux build and live MySQL/TLS/Render deployment were not executed. The original client/server lockfiles include Linux optional dependencies and are preserved. The actual cloud build and integration must be verified from Render Logs.
