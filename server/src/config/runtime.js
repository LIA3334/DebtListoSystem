const fs = require("node:fs");
const production = (env = process.env) => env.RENDER === "true" || env.NODE_ENV === "production";
function allowedOrigins(env = process.env) {
  const values = [env.RENDER_EXTERNAL_URL, env.CLIENT_URL].filter(Boolean);
  if (!production(env)) values.push("http://localhost:5173", "http://localhost:5000");
  return [...new Set(values.map(value => new URL(value).origin))];
}
function databaseOptions(env = process.env) {
  const prod = production(env);
  if (prod) {
    for (const key of ["DB_HOST", "DB_PORT", "DB_USER", "DB_PASSWORD", "DB_NAME"]) {
      if (!env[key]) throw Error(`Missing required environment variable: ${key}`);
    }
    if (!env.DB_SSL_CA && !env.DB_SSL_CA_FILE) throw Error("Set DB_SSL_CA or DB_SSL_CA_FILE for verified database TLS.");
  }
  const port = Number(env.DB_PORT || 3306);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("Invalid DB_PORT.");
  const ca = env.DB_SSL_CA ? env.DB_SSL_CA.replace(/\\n/g, "\n") : env.DB_SSL_CA_FILE ? fs.readFileSync(env.DB_SSL_CA_FILE, "utf8") : undefined;
  if (ca && !ca.includes("-----BEGIN CERTIFICATE-----")) throw Error("Invalid database CA certificate.");
  return {
    host: env.DB_HOST || "localhost", port,
    user: env.DB_USER || "root", password: env.DB_PASSWORD || "",
    database: env.DB_NAME || "debtlisto_db", charset: "utf8mb4",
    waitForConnections: true, connectionLimit: prod ? 5 : 10, queueLimit: 100,
    connectTimeout: 10000, dateStrings: true, timezone: "Z",
    supportBigNumbers: true, bigNumberStrings: false,
    ...(ca ? { ssl: { ca, rejectUnauthorized: true, verifyIdentity: true, minVersion: "TLSv1.2" } } : {}),
  };
}
module.exports = { production, allowedOrigins, databaseOptions };
