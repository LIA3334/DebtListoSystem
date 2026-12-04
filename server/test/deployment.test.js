const test = require('node:test');
const assert = require('node:assert/strict');
const { production, allowedOrigins, databaseOptions } = require('../src/config/runtime');
const cloud = {
  RENDER: 'true', RENDER_EXTERNAL_URL: 'https://demo.example.com',
  DB_HOST: 'mysql.example.com', DB_PORT: '12345', DB_USER: 'demo',
  DB_PASSWORD: 'test-only', DB_NAME: 'defaultdb',
  DB_SSL_CA: '-----BEGIN CERTIFICATE-----\nTEST\n-----END CERTIFICATE-----'
};
test('local development defaults are retained', () => {
  const options = databaseOptions({});
  assert.equal(options.host, 'localhost');
  assert.equal(options.database, 'debtlisto_db');
  assert.equal(options.ssl, undefined);
  assert.deepEqual(allowedOrigins({}), ['http://localhost:5173', 'http://localhost:5000']);
});
test('Render origin is derived from service URL and custom origin is opt-in', () => {
  assert.equal(production(cloud), true);
  assert.deepEqual(allowedOrigins(cloud), ['https://demo.example.com']);
  assert.deepEqual(allowedOrigins({...cloud, CLIENT_URL:'https://custom.example.com/'}), ['https://demo.example.com','https://custom.example.com']);
});
test('production uses verified TLS and provider port/database', () => {
  const o = databaseOptions(cloud);
  assert.equal(o.port, 12345);
  assert.equal(o.database, 'defaultdb');
  assert.equal(o.ssl.rejectUnauthorized, true);
  assert.equal(o.ssl.verifyIdentity, true);
  assert.equal(o.ssl.minVersion, 'TLSv1.2');
  assert.equal(o.connectionLimit, 5);
});
test('production fails closed when connection secrets or TLS are missing', () => {
  assert.throws(() => databaseOptions({...cloud,DB_PASSWORD:''}), /DB_PASSWORD/);
  assert.throws(() => databaseOptions({...cloud,DB_SSL_CA:''}), /verified database TLS/);
  assert.throws(() => databaseOptions({...cloud,DB_SSL_CA:'invalid'}), /Invalid database CA/);
  assert.throws(() => databaseOptions({...cloud,DB_PORT:'0'}), /Invalid DB_PORT/);
});
test('escaped PEM newlines are converted', () => {
  const o = databaseOptions({...cloud,DB_SSL_CA:cloud.DB_SSL_CA.replace(/\n/g,'\\n')});
  assert.equal(o.ssl.ca, cloud.DB_SSL_CA);
});
test('bootstrap SQL contains only additive schema and policy defaults', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const sql = fs.readFileSync(path.join(__dirname,'../schema/bootstrap.sql'),'utf8').replace(/^\s*--[^\n]*$/gm,'');
  const statements=sql.split(';').map(s=>s.trim()).filter(Boolean);
  assert.equal(statements.filter(s=>/^CREATE TABLE IF NOT EXISTS/i.test(s)).length,21);
  assert.equal(statements.filter(s=>/^INSERT IGNORE INTO (settings|term_rates)\b/i.test(s)).length,2);
  assert.equal(statements.length,23);
  for (const t of ['users','customers','debts','installments','sessions','migration_log','admin_photos','product_photos','customer_photos']) assert.match(sql,new RegExp('CREATE TABLE IF NOT EXISTS '+t+'\\b'));
});
