require("dotenv").config();
const bcrypt = require("bcryptjs");
const db = require("./config/db");
async function seedAdmin() {
  const username = process.env.ADMIN_USERNAME || "admin";
  const password = process.env.ADMIN_PASSWORD;
  if (!password || password.length < 8 || Buffer.byteLength(password) > 72) {
    throw new Error(
      "Set ADMIN_PASSWORD in server/.env to 8–72 bytes before seeding.",
    );
  }
  const [rows] = await db.query("SELECT id, role FROM users WHERE username=?", [
    username,
  ]);
  if (rows.length) {
    if (rows[0].role !== "admin")
      throw new Error(
        "Existing username belongs to a customer; choose a different ADMIN_USERNAME.",
      );
    console.log(`Admin account '${username}' already exists. No changes made.`);
  } else {
    const hash = await bcrypt.hash(password, 12);
    await db.query(
      "INSERT INTO users (username,password,role,status) VALUES (?,?,'admin','active')",
      [username, hash],
    );
    console.log(`Admin '${username}' created successfully.`);
  }
}
if (require.main === module) seedAdmin()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => db.end());

module.exports = seedAdmin;
