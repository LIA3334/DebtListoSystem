require("dotenv").config();
const fs = require("node:fs");
const path = require("node:path");
async function main() {
  if (!fs.existsSync(path.resolve(__dirname, "../../client/dist/index.html"))) {
    throw Error("Frontend build missing. Run npm run build from the repository root.");
  }
  await require("./bootstrap")();
  require("./app").start();
}
main().catch(async e => {
  console.error("Startup failed:", e.code || e.message);
  try { await require("./config/db").end(); } catch (_) {}
  process.exit(1);
});
