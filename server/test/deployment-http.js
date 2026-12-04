// Test the real Express HTTP middleware/routes with a simulated DB. No records are written.
const assert = require('node:assert/strict');
Object.assign(process.env, { RENDER:'true', NODE_ENV:'production', RENDER_EXTERNAL_URL:'https://debtlisto.example.com', DB_HOST:'mysql.example.com', DB_PORT:'12345', DB_USER:'test', DB_PASSWORD:'test-only', DB_NAME:'defaultdb', DB_SSL_CA:'-----BEGIN CERTIFICATE-----\nTEST\n-----END CERTIFICATE-----' });
delete process.env.CLIENT_URL;
const bcrypt = require('bcryptjs');
const db = require('../src/config/db');
const app = require('../src/app');
const pw = bcrypt.hashSync('Test-only-password!', 4);
let session;
db.execute = async (sql, params) => {
  if (sql.includes('SELECT u.*')) return [[{id:1,username:'demo',password:pw,role:'customer',customer_id:1,status:'active',full_name:'Demo'}]];
  if (sql.includes('INSERT INTO sessions')) {session=params[0];return [{affectedRows:1}];}
  if (sql.includes('SELECT u.id,u.username')) return [params[0]===session ? [{id:1,username:'demo',role:'customer',customer_id:1,full_name:'Demo'}] : []];
  if (sql.includes('DELETE FROM sessions')) { session=null; return [{affectedRows:1}]; }
  if (sql.includes('migration_log')) return [[{name:'legacy-v2'}]];
  if (sql==='SELECT 1' || sql.includes('LIMIT 0')) return [[]];
  throw Error('Unmocked SQL');
};
const server=app.listen(0,'127.0.0.1',async()=>{
  const base='http://127.0.0.1:'+server.address().port;
  const request=(path,method='GET',body,origin,cookie)=>fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(origin?{Origin:origin}:{}),...(cookie?{Cookie:cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});
  try {
    assert.equal((await request('/api/health')).status,200);
    const body={username:'demo',password:'Test-only-password!'};
    assert.equal((await request('/api/auth/login','POST',body,'https://evil.example')).status,403);
    const login=await request('/api/auth/login','POST',body,'https://debtlisto.example.com');
    assert.equal(login.status,200);
    const header=login.headers.get('set-cookie');
    assert.match(header,/HttpOnly/i); assert.match(header,/Secure/i); assert.match(header,/SameSite=Strict/i);
    const cookie=header.split(';')[0];
    assert.equal((await request('/api/auth/me','GET',null,null,cookie)).status,200);
    assert.equal((await request('/api/customers','GET',null,null,cookie)).status,403);
    assert.equal((await request('/api/auth/logout','POST',{},'https://debtlisto.example.com',cookie)).status,200);
    assert.equal((await request('/api/auth/me','GET',null,null,cookie)).status,401);
    console.log('Simulated HTTP checks passed: health, origin, secure cookie, session, role restriction, logout.');
  } catch (e) { console.error(e); process.exitCode=1; }
  finally {server.close(); await db.end();}
});
