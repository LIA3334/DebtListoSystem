const express = require('express'), bcrypt = require('bcryptjs'), crypto = require('node:crypto');
const f = require('../services/finance');
const { db, rows, tx, audit } = require('../services/store');
const { authenticate, hash, tokenOf, cookieOptions } = require('../middleware/auth');
const r = require('../middleware/router')();
const passwordText = value => { if (typeof value !== 'string' || Buffer.byteLength(value) > 72 || !value.length)
    f.fail('Enter a valid password (maximum 72 bytes).'); return value; };
const attempts = new Map();
function throttle(req, res, next) { const k = req.ip; const now = Date.now(); for (const [key, v] of attempts)
    if (v.until <= now)
        attempts.delete(key); if (!attempts.has(k))
    attempts.set(k, { n: 0, until: now + 15 * 60000 }); if (++attempts.get(k).n > 20)
    return res.status(429).json({ message: 'Too many attempts. Try again in 15 minutes.' }); next(); }
r.post('/register', throttle, async (req, res) => { const b = req.body; const username = f.text(b.username, 80, true); const password = passwordText(b.password); if (Buffer.byteLength(password) > 72 || password.length < 8)
    f.fail('Password must be 8–72 bytes.'); const full = f.text(b.full_name, 150, true); const p = await bcrypt.hash(password, 12); await tx(async (c) => { const customer = await rows(c, 'INSERT INTO customers(full_name,contact_number,address) VALUES(?,?,?)', [full, f.text(b.contact_number || '', 30), f.text(b.address || '', 255)]); await rows(c, "INSERT INTO users(username,password,role,customer_id,status) VALUES(?,?,'customer',?,'pending')", [username, p, customer.insertId]); }); res.status(201).json({ message: 'Registration submitted. Await admin activation.' }); });
r.post('/login', throttle, async (req, res) => { const username = f.text(req.body.username, 80, true), password = passwordText(req.body.password); const [u] = await rows(db, 'SELECT u.*,c.full_name,CASE WHEN u.role=\'admin\' THEN ap.image_version ELSE cp.image_version END photo_version FROM users u LEFT JOIN customers c ON c.id=u.customer_id LEFT JOIN customer_photos cp ON cp.customer_id=u.customer_id LEFT JOIN admin_photos ap ON ap.user_id=u.id WHERE username=?', [username]); if (!u || !(await bcrypt.compare(password, u.password)))
    f.fail('Incorrect username or password.', 401); if (u.status !== 'active')
    f.fail('Account is awaiting activation or inactive.', 403); const token = crypto.randomBytes(32).toString('hex'); await rows(db, 'INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 8 HOUR))', [hash(token), u.id]); res.cookie('debtlisto_session', token, cookieOptions); res.json({ user: { id: u.id, username: u.username, role: u.role, customer_id: u.customer_id, full_name: u.full_name, photo_version: u.photo_version } }); });
r.get('/me', authenticate, (req, res) => res.json(req.user));
r.post('/logout', async (req, res) => { const t = tokenOf(req); if (t)
    await rows(db, 'DELETE FROM sessions WHERE token_hash=?', [hash(t)]); res.clearCookie('debtlisto_session', { ...cookieOptions, maxAge: undefined }); res.json({ message: 'Signed out.' }); });
r.post('/password', authenticate, async (req, res) => { const old = passwordText(req.body.old_password), p = passwordText(req.body.password); if (p.length < 8 || Buffer.byteLength(p) > 72)
    f.fail('Password must be 8–72 bytes.'); await tx(async (c) => { const [u] = await rows(c, 'SELECT password FROM users WHERE id=? FOR UPDATE', [req.user.id]); if (!await bcrypt.compare(old, u.password))
    f.fail('Incorrect current password.'); await rows(c, 'UPDATE users SET password=? WHERE id=?', [await bcrypt.hash(p, 12), req.user.id]); await rows(c, 'DELETE FROM sessions WHERE user_id=?', [req.user.id]); await audit(c, req.user.id, 'password_changed', req.user.id); }); res.clearCookie('debtlisto_session', { ...cookieOptions, maxAge: undefined }); res.json({ message: 'Password changed. Sign in again.' }); });
module.exports = r;
