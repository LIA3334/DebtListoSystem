require("dotenv").config();
const fs = require("node:fs");
const path = require("node:path");
const db = require("./config/db");
const migrate = require("./migrate");
const seedAdmin = require("./seedAdmin");
// The bundled SQL is reviewed, schema-only DDL and default settings.
// Execute one statement at a time; no multiStatements on application connections.
async function bootstrap() {
  const sql = fs.readFileSync(path.join(__dirname, "../schema/bootstrap.sql"), "utf8");
  const statements = sql.replace(/^\s*--[^\n]*$/gm, "").split(";").map(s => s.trim()).filter(Boolean);
  for (const statement of statements) await db.query(statement);
  await migrate();
  const [admins] = await db.execute("SELECT id FROM users WHERE role='admin' AND status='active' LIMIT 1");
  if (!admins.length) {
    const password = process.env.ADMIN_PASSWORD || "";
    if (password.length < 12 || Buffer.byteLength(password) > 72) {
      throw Error("Set a unique ADMIN_PASSWORD of 12–72 bytes for the first admin account.");
    }
    await seedAdmin();
    const [created] = await db.execute("SELECT id FROM users WHERE role='admin' AND status='active' LIMIT 1");
    if (!created.length) throw Error("No active administrator. Restore an admin account before starting.");
  } else console.log("Existing administrator retained.");
  console.log("Database schema and initial account ready.");
}
if (require.main === module) bootstrap().catch(e => {
  console.error("Database setup failed:", e.code || e.message);
  process.exitCode = 1;
}).finally(() => db.end());
module.exports = bootstrap;
