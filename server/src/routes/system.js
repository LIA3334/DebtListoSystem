const express = require('express'), crypto = require('node:crypto');
const f = require('../services/finance');
const { parseImage } = require('../services/images');
const { savePhoto, sendPhoto } = require('../services/photoStore');
const { db, rows, tx, audit, notify, settings, lockCustomer, balanceSQL, refreshDebt, refreshCustomer, refreshAll } = require('../services/store');
const { authenticate, allowRoles } = require('../middleware/auth');
const r = require('../middleware/router')(), admin = allowRoles('admin');
r.use(authenticate);
// All financial routes require a completed legacy import, including a fresh empty database.
r.use(async (req, res, next) => { try {
    const m = await rows(db, "SELECT name FROM migration_log WHERE name='legacy-v2'");
    if (!m.length)
        return res.status(503).json({ message: 'Run npm run migrate before using the system.' });
    next();
}
catch (e) {
    next(e);
} });
const id = v => f.integer(v, 1, 2147483647), actor = req => req.user.id, own = req => req.user.role === 'customer' ? req.user.customer_id : null;
const scoped = (req, alias = 'd') => own(req) ? { sql: ` WHERE ${alias}.customer_id=?`, params: [own(req)] } : { sql: '', params: [] };
const digest = b => crypto.createHash('sha256').update(JSON.stringify(b)).digest('hex');
const confirm = b => { if (b.confirm !== true)
    f.fail('Explicit confirmation is required.'); };
const flag = v => { if (typeof v !== 'boolean')
    f.fail('Invalid checkbox value.'); return v; };
const getDebt = async (c, k) => { const [d] = await rows(c, 'SELECT * FROM debts WHERE id=?', [k]); if (!d)
    f.fail('Debt not found.', 404); return d; };
const access = (req, k) => { if (own(req) && Number(k) !== Number(own(req)))
    f.fail('Access denied.', 403); };
const payMethods = ['Cash', 'GCash', 'Maya', 'Bank transfer', 'Other'];
async function makeQuote(c, b) { const s = await settings(c, true); const kind = b.kind; if (!['cash', 'product'].includes(kind))
    f.fail('Invalid borrowing type.'); let principal, items = []; if (kind === 'cash')
    principal = f.cents(b.amount);
else {
    if (!Array.isArray(b.items) || !b.items.length || b.items.length > 50)
        f.fail('Select 1–50 products.');
    const seen = new Set();
    principal = 0;
    for (const item of b.items) {
        const pid = id(item.product_id), quantity = f.integer(item.quantity, 1, 10000);
        if (seen.has(pid))
            f.fail('Combine duplicate products.');
        seen.add(pid);
        const [p] = await rows(c, 'SELECT * FROM products WHERE id=?', [pid]);
        if (!p || !p.available || !p.eligible || p.stock < quantity)
            f.fail('A selected product is unavailable or has insufficient stock.', 409);
        items.push({ product_id: pid, product_name: p.name, quantity, unit_cents: Number(p.price_cents) });
        principal += Number(p.price_cents) * quantity;
    }
} const months = f.integer(b.months, 1, 12); const rate = s.rates.find(x => x.months === months); if (!rate)
    f.fail('Invalid term.'); const start = f.today(); const q = f.quote(principal, months, rate.rate_bps, Number(s.threshold_cents), start); const policy = { threshold_cents: Number(s.threshold_cents), penalty_mode: s.penalty_mode, penalty_value: s.penalty_value, grace_days: s.grace_days, penalty_cap_cents: Number(s.penalty_cap_cents) }; const result = { ...q, ...policy, kind, items, proposed_date: start, settings_version: s.version }; return { ...result, quote_key: crypto.createHash('sha256').update(JSON.stringify(result)).digest('hex') }; }
r.get('/settings', async (req, res) => res.json(await settings(db)));
r.put('/settings', admin, async (req, res) => { const b = req.body; confirm(b); const threshold = f.cents(b.threshold, 0); const mode = b.penalty_mode; if (!['fixed', 'percent'].includes(mode))
    f.fail('Invalid penalty type.'); const value = mode === 'fixed' ? f.cents(b.penalty_value, 0) : f.cents(b.penalty_value, 0); if (mode === 'percent' && value > 10000)
    f.fail('Penalty percentage cannot exceed 100%.'); const cap = f.cents(b.penalty_cap, 0), grace = f.integer(b.grace_days, 0, 365); if (!Array.isArray(b.reminder_days) || b.reminder_days.length > 20)
    f.fail('Invalid reminder schedule.'); const reminders = [...new Set(b.reminder_days.map(x => f.integer(x, 1, 365)))].sort((a, b) => b - a).join(','); const rates = f.terms.map(m => { const v = f.cents(b.rates?.[m], 0); if (v > 10000)
    f.fail('Interest rate cannot exceed 100%.'); return [m, v]; }); await tx(async (c) => { const before = await settings(c, true); await rows(c, 'UPDATE settings SET threshold_cents=?,penalty_mode=?,penalty_value=?,grace_days=?,penalty_cap_cents=?,reminder_days=?,version=version+1 WHERE id=1', [threshold, mode, value, grace, cap, reminders]); for (const [m, v] of rates)
    await rows(c, 'UPDATE term_rates SET rate_bps=? WHERE months=?', [v, m]); await audit(c, actor(req), 'settings_updated', 1, { before, after: await settings(c) }); }); res.json({ message: 'Settings saved for future requests.' }); });
r.get('/products', async (req, res) => res.json(await rows(db, 'SELECT p.*,ph.image_version photo_version FROM products p LEFT JOIN product_photos ph ON ph.product_id=p.id' + (own(req) ? ' WHERE p.available=TRUE AND p.eligible=TRUE' : '') + ' ORDER BY p.name')));
r.get('/products/:id/photo', async (req,res) => { const k=id(req.params.id); const [photo]=await rows(db, 'SELECT ph.mime_type,ph.image_data FROM product_photos ph JOIN products p ON p.id=ph.product_id WHERE p.id=?' + (own(req) ? ' AND p.available=TRUE AND p.eligible=TRUE' : ''), [k]); return sendPhoto(res,photo); });
r.post('/products', admin, async (req, res) => { const b = req.body; const image = b.photo === undefined ? undefined : parseImage(b.photo); const vals = [f.text(b.name, 150, true), f.text(b.category, 100, true), f.text(b.description || '', 1000), f.cents(b.price), f.integer(b.stock, 0, 1000000), flag(b.available), flag(b.eligible)]; const result = await tx(async (c) => { const x = await rows(c, 'INSERT INTO products(name,category,description,price_cents,stock,available,eligible) VALUES(?,?,?,?,?,?,?)', vals); await rows(c, 'INSERT INTO inventory_movements(product_id,delta,actor_id,reason) VALUES(?,?,?,?)', [x.insertId, vals[4], actor(req), 'Initial stock']); await savePhoto(c,'product',x.insertId,image); await audit(c, actor(req), 'product_created', x.insertId, { photo: image?.version || null }); return x.insertId; }); res.status(201).json({ id: result }); });
r.put('/products/:id', admin, async (req, res) => { const k = id(req.params.id), b = req.body; const image = b.photo === undefined ? undefined : parseImage(b.photo); const vals = [f.text(b.name, 150, true), f.text(b.category, 100, true), f.text(b.description || '', 1000), f.cents(b.price), flag(b.available), flag(b.eligible)]; await tx(async (c) => { const [p] = await rows(c, 'SELECT * FROM products WHERE id=? FOR UPDATE', [k]); if (!p)
    f.fail('Product not found.', 404); await rows(c, 'UPDATE products SET name=?,category=?,description=?,price_cents=?,available=?,eligible=? WHERE id=?', [...vals, k]); await savePhoto(c,'product',k,image); await audit(c, actor(req), 'product_updated', k, { before: p, ...(image !== undefined ? { photo: image?.version || null } : {}) }); }); res.json({ message: 'Product updated.' }); });
// Reversible catalog removal preserves product IDs, photos, inventory and debt history.
r.post('/products/:id/availability', admin, async (req, res) => {
    const k = id(req.params.id), available = flag(req.body.available); confirm(req.body);
    await tx(async c => {
        const [p] = await rows(c, 'SELECT * FROM products WHERE id=? FOR UPDATE', [k]);
        if (!p) f.fail('Product not found.', 404);
        if (Boolean(p.available) === available) return;
        await rows(c, 'UPDATE products SET available=? WHERE id=?', [available, k]);
        await audit(c, actor(req), available ? 'product_restored' : 'product_removed_from_catalog', k, { before: Boolean(p.available), available });
    });
    res.json({ message: available ? 'Product restored.' : 'Product removed from catalog.' });
});
r.post('/products/:id/stock', admin, async (req, res) => { const k = id(req.params.id), delta = f.integer(req.body.delta, -1000000, 1000000), reason = f.text(req.body.reason, 150, true); confirm(req.body); if (!delta)
    f.fail('Stock change cannot be zero.'); await tx(async (c) => { const [p] = await rows(c, 'SELECT * FROM products WHERE id=? FOR UPDATE', [k]); if (!p)
    f.fail('Product not found.', 404); if (p.stock + delta < 0 || p.stock + delta > 1000000)
    f.fail('Invalid resulting stock.'); await rows(c, 'UPDATE products SET stock=stock+? WHERE id=?', [delta, k]); await rows(c, 'INSERT INTO inventory_movements(product_id,delta,actor_id,reason) VALUES(?,?,?,?)', [k, delta, actor(req), reason]); await audit(c, actor(req), 'stock_adjusted', k, { delta, reason }); }); res.json({ message: 'Stock adjusted.' }); });
r.get('/inventory', admin, async (req, res) => res.json(await rows(db, 'SELECT m.*,p.name FROM inventory_movements m JOIN products p ON p.id=m.product_id ORDER BY m.id DESC')));
r.get('/customers', admin, async (req, res) => { await refreshAll(); res.json(await rows(db, `SELECT c.*,l.limit_cents,u.status account_status,u.username,cp.image_version photo_version,COALESCE(b.balance,0) balance_cents,COALESCE(b.overdue,0) overdue_count,COALESCE(d.active_count,0) active_count,COALESCE(d.completed_count,0) completed_count FROM customers c LEFT JOIN customer_limits l ON l.customer_id=c.id LEFT JOIN users u ON u.customer_id=c.id LEFT JOIN customer_photos cp ON cp.customer_id=c.id LEFT JOIN (SELECT d.customer_id,SUM(${balanceSQL}) balance,SUM(i.due_date<? AND ${balanceSQL}>0) overdue FROM installments i JOIN debts d ON d.id=i.debt_id GROUP BY d.customer_id) b ON b.customer_id=c.id LEFT JOIN (SELECT customer_id,SUM(status='active') active_count,SUM(status='completed') completed_count FROM debts GROUP BY customer_id) d ON d.customer_id=c.id ORDER BY c.full_name`, [f.today()])); });
r.get('/customers/:id/photo', admin, async (req, res) => {
    const [photo] = await rows(db, 'SELECT mime_type,image_data FROM customer_photos WHERE customer_id=?', [id(req.params.id)]);
    return sendPhoto(res, photo);
});
r.get('/profile', async (req, res) => { if (!own(req))
    return res.json(req.user); const [p] = await rows(db, 'SELECT c.*,l.limit_cents FROM customers c LEFT JOIN customer_limits l ON l.customer_id=c.id WHERE c.id=?', [own(req)]); res.json(p); });
r.get('/profile/photo', allowRoles('admin', 'customer'), async (req, res) => {
    const [photo] = req.user.role === 'admin'
        ? await rows(db, 'SELECT mime_type,image_data FROM admin_photos WHERE user_id=?', [actor(req)])
        : await rows(db, 'SELECT mime_type,image_data FROM customer_photos WHERE customer_id=?', [own(req)]);
    return sendPhoto(res, photo);
});
r.put('/profile/photo', allowRoles('admin', 'customer'), async (req, res) => {
    const image = parseImage(req.body.photo);
    await tx(async c => {
        if (req.user.role === 'admin') {
            const [u] = await rows(c, "SELECT id FROM users WHERE id=? AND role='admin' AND status='active' FOR UPDATE", [actor(req)]);
            if (!u) f.fail('Account unavailable.', 403);
            await savePhoto(c, 'admin', actor(req), image);
            await audit(c, actor(req), image ? 'admin_profile_photo_updated' : 'admin_profile_photo_removed', actor(req));
        } else {
            await lockCustomer(c, own(req));
            await savePhoto(c, 'customer', own(req), image);
            await audit(c, actor(req), image ? 'profile_photo_updated' : 'profile_photo_removed', own(req));
        }
    });
    res.json({ photo_version: image?.version || null });
});
const customerFields = b => [f.text(b.full_name, 150, true), f.text(b.contact_number || '', 30), f.text(b.address || '', 255)];
r.post('/customers', admin, async (req, res) => { const b = req.body; const k = await tx(async (c) => { const v = await rows(c, 'INSERT INTO customers(full_name,contact_number,address) VALUES(?,?,?)', customerFields(b)); await rows(c, 'INSERT INTO customer_limits(customer_id,limit_cents) VALUES(?,?)', [v.insertId, b.limit === '' || b.limit == null ? null : f.cents(b.limit, 0)]); await audit(c, actor(req), 'customer_created', v.insertId); return v.insertId; }); res.status(201).json({ id: k }); });
r.put('/customers/:id', admin, async (req, res) => { const k = id(req.params.id), b = req.body; await tx(async (c) => { const before = await lockCustomer(c, k); await rows(c, 'UPDATE customers SET full_name=?,contact_number=?,address=? WHERE id=?', [...customerFields(b), k]); await rows(c, 'INSERT INTO customer_limits(customer_id,limit_cents) VALUES(?,?) ON DUPLICATE KEY UPDATE limit_cents=VALUES(limit_cents)', [k, b.limit === '' || b.limit == null ? null : f.cents(b.limit, 0)]); await audit(c, actor(req), 'customer_updated', k, { before, limit: b.limit }); }); res.json({ message: 'Customer updated.' }); });
r.get('/users', admin, async (req, res) => res.json(await rows(db, 'SELECT u.id,u.username,u.role,u.status,u.created_at,c.full_name FROM users u LEFT JOIN customers c ON c.id=u.customer_id ORDER BY u.id DESC')));
r.put('/users/:id/status', admin, async (req, res) => { const k = id(req.params.id), s = req.body.status; if (!['active', 'pending', 'inactive'].includes(s))
    f.fail('Invalid status.'); await tx(async (c) => { const [u] = await rows(c, "SELECT * FROM users WHERE id=? AND role='customer' FOR UPDATE", [k]); if (!u)
    f.fail('Customer account not found.', 404); await rows(c, 'UPDATE users SET status=? WHERE id=?', [s, k]); if (s !== 'active')
    await rows(c, 'DELETE FROM sessions WHERE user_id=?', [k]); await audit(c, actor(req), 'account_status', k, { before: u.status, after: s }); }); res.json({ message: 'Account updated.' }); });
r.post('/debts/quote', async (req, res) => res.json(await tx(c => makeQuote(c, req.body))));
r.post('/debts', async (req, res) => { const b = req.body; confirm(b); const customer = own(req) || id(b.customer_id), key = f.text(b.request_key, 100, true), description = f.text(b.description || (b.kind === 'cash' ? 'Cash borrowing' : 'Product borrowing'), 500, true); const requestHash = digest({ customer, quote: b.quote_key, description }); const k = await tx(async (c) => { await lockCustomer(c, customer); const [existing] = await rows(c, 'SELECT id,customer_id,request_hash FROM debts WHERE request_key=?', [key]); if (existing) {
    if (existing.customer_id !== customer || existing.request_hash !== requestHash)
        f.fail('Request key already used.', 409);
    return existing.id;
} const q = await makeQuote(c, b); if (q.quote_key !== b.quote_key)
    f.fail('Quote changed. Preview again before submitting.', 409); const d = await rows(c, 'INSERT INTO debts(customer_id,kind,description,principal_cents,interest_cents,months,rate_bps,threshold_cents,penalty_mode,penalty_value,grace_days,penalty_cap_cents,proposed_date,request_key,request_hash) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [customer, q.kind, description, q.principal_cents, q.interest_cents, q.months, q.rate_bps, q.threshold_cents, q.penalty_mode, q.penalty_value, q.grace_days, q.penalty_cap_cents, q.proposed_date, key, requestHash]); for (const item of q.items)
    await rows(c, 'INSERT INTO debt_items(debt_id,product_id,product_name,quantity,unit_cents) VALUES(?,?,?,?,?)', [d.insertId, item.product_id, item.product_name, item.quantity, item.unit_cents]); await audit(c, actor(req), 'debt_requested', d.insertId, { quote: q }); return d.insertId; }); res.status(201).json({ id: k, message: 'Borrowing request submitted.' }); });
async function checkLimit(c, d) { const [l] = await rows(c, 'SELECT limit_cents FROM customer_limits WHERE customer_id=?', [d.customer_id]); if (l?.limit_cents == null)
    return; const [a] = await rows(c, `SELECT COALESCE(SUM(${balanceSQL}),0) balance FROM installments i JOIN debts d ON d.id=i.debt_id WHERE d.customer_id=? AND d.status='active'`, [d.customer_id]); const [b] = await rows(c, "SELECT COALESCE(SUM(principal_cents+interest_cents),0) reserved FROM debts WHERE customer_id=? AND status='approved' AND id<>?", [d.customer_id, d.id]); if (Number(a.balance) + Number(b.reserved) + Number(d.principal_cents) + Number(d.interest_cents) > Number(l.limit_cents))
    f.fail('Customer credit limit would be exceeded.', 409); }
r.post('/debts/:id/decision', admin, async (req, res) => { const k = id(req.params.id), b = req.body; confirm(b); if (!['approved', 'rejected'].includes(b.status))
    f.fail('Invalid decision.'); const note = f.text(b.note || '', 500, b.status === 'rejected'); await tx(async (c) => { let d = await getDebt(c, k); await refreshCustomer(c, d.customer_id); d = await getDebt(c, k); if (d.status !== 'requested' && !(d.status === 'approved' && b.status === 'rejected'))
    f.fail('Request already processed.', 409); if (b.status === 'approved')
    await checkLimit(c, d); await rows(c, 'UPDATE debts SET status=?,decision_note=? WHERE id=?', [b.status, note, k]); await audit(c, actor(req), 'debt_' + b.status, k, { note }); await notify(c, d.customer_id, 'decision:' + k + ':' + b.status, `Borrowing request #${k} ${b.status}. ${note}`); }); res.json({ message: 'Decision saved.' }); });
r.post('/debts/:id/release', admin, async (req, res) => { const k = id(req.params.id); confirm(req.body); await tx(async (c) => { let d = await getDebt(c, k); await refreshCustomer(c, d.customer_id); d = await getDebt(c, k); if (d.status !== 'approved')
    f.fail('Only an approved, unreleased debt can be released.', 409); await checkLimit(c, d); const items = await rows(c, 'SELECT * FROM debt_items WHERE debt_id=? ORDER BY product_id', [k]); for (const item of items) {
    const [p] = await rows(c, 'SELECT * FROM products WHERE id=? FOR UPDATE', [item.product_id]);
    if (!p.available || !p.eligible || p.stock < item.quantity)
        f.fail('Insufficient or unavailable inventory for ' + item.product_name, 409);
    await rows(c, 'UPDATE products SET stock=stock-? WHERE id=?', [item.quantity, p.id]);
    await rows(c, 'INSERT INTO inventory_movements(product_id,debt_id,delta,actor_id,reason) VALUES(?,?,?,?,?)', [p.id, k, -item.quantity, actor(req), 'Debt released']);
} const start = f.today(), q = f.quote(Number(d.principal_cents), d.months, d.rate_bps, Number(d.threshold_cents), start); for (const i of q.schedule)
    await rows(c, 'INSERT INTO installments(debt_id,number,due_date,principal_cents,interest_cents) VALUES(?,?,?,?,?)', [k, i.number, i.due_date, i.principal_cents, i.interest_cents]); await rows(c, "UPDATE debts SET status='active',released_date=? WHERE id=?", [start, k]); await audit(c, actor(req), 'debt_released', k, { start, schedule: q.schedule }); await notify(c, d.customer_id, 'released:' + k, `Debt #${k} released. First payment is due ${q.schedule[0].due_date}.`); }); res.json({ message: 'Debt released and installments generated.' }); });
r.get('/debts', async (req, res) => { await refreshAll(own(req)); const s = scoped(req); const d = await rows(db, `SELECT d.*,c.full_name,COALESCE(b.balance,0) balance_cents FROM debts d JOIN customers c ON c.id=d.customer_id LEFT JOIN (SELECT debt_id,SUM(${balanceSQL}) balance FROM installments i GROUP BY debt_id) b ON b.debt_id=d.id${s.sql} ORDER BY d.id DESC`, s.params); const items = await rows(db, 'SELECT di.* FROM debt_items di JOIN debts d ON d.id=di.debt_id' + s.sql, s.params); const map = new Map(); for (const item of items) {
    if (!map.has(item.debt_id))
        map.set(item.debt_id, []);
    map.get(item.debt_id).push(item);
} res.json(d.map(x => ({ ...x, items: map.get(x.id) || [] }))); });
r.get('/installments', async (req, res) => { await refreshAll(own(req)); const s = scoped(req); const list = await rows(db, 'SELECT i.*,d.customer_id,d.description,c.full_name FROM installments i JOIN debts d ON d.id=i.debt_id JOIN customers c ON c.id=d.customer_id' + s.sql + ' ORDER BY i.due_date,i.id', s.params); res.json(list.map(i => ({ ...i, balance_cents: f.remaining(i), status: f.status(i) }))); });
r.post('/installments/:id/penalty', admin, async (req, res) => { const k = id(req.params.id), b = req.body; confirm(b); const amount = f.cents(b.amount, 0), reason = f.text(b.reason, 500, true); await tx(async (c) => { const [old] = await rows(c, 'SELECT i.*,d.customer_id FROM installments i JOIN debts d ON d.id=i.debt_id WHERE i.id=?', [k]); if (!old)
    f.fail('Installment not found.', 404); await refreshCustomer(c, old.customer_id); const [i] = await rows(c, 'SELECT * FROM installments WHERE id=? FOR UPDATE', [k]); if (amount < Number(i.penalty_paid))
    f.fail('Cannot waive a penalty already paid. Reverse the payment first.'); if (f.remaining(i) === 0 && amount > Number(i.penalty_cents))
    f.fail('Cannot add penalties to a settled installment.'); if (!i.penalty_assessed)
    f.fail('No penalty has been assessed.'); if (amount > Number(i.penalty_cents))
    f.fail('Adjustments may only reduce or waive assessed penalties.'); await rows(c, 'UPDATE installments SET penalty_cents=?,penalty_assessed=TRUE WHERE id=?', [amount, k]); await audit(c, actor(req), 'penalty_adjusted', k, { before: i.penalty_cents, after: amount, reason }); await refreshDebt(c, i.debt_id); await notify(c, old.customer_id, 'adjustment:' + k + ':' + crypto.randomUUID(), `Penalty adjusted on installment #${k}: ${reason}`); }); res.json({ message: 'Penalty adjusted.' }); });
const paymentRows = async (req) => { const s = scoped(req, 'p'); return rows(db, 'SELECT p.*,c.full_name,COALESCE(a.principal,0) principal_collected,COALESCE(a.interest,0) interest_collected,COALESCE(a.penalty,0) penalty_collected FROM payment_transactions p JOIN customers c ON c.id=p.customer_id LEFT JOIN (SELECT payment_id,SUM(principal_cents) principal,SUM(interest_cents) interest,SUM(penalty_cents) penalty FROM payment_allocations GROUP BY payment_id) a ON a.payment_id=p.id' + s.sql + ' ORDER BY p.payment_date DESC,p.id DESC', s.params); };
r.get('/payments', async (req, res) => res.json(await paymentRows(req)));
r.get('/payments/:id', async (req, res) => { const [p] = await rows(db, 'SELECT p.*,c.full_name FROM payment_transactions p JOIN customers c ON c.id=p.customer_id WHERE p.id=?', [id(req.params.id)]); if (!p)
    f.fail('Payment not found.', 404); access(req, p.customer_id); const allocations = await rows(db, 'SELECT a.*,i.number,i.due_date,i.debt_id FROM payment_allocations a JOIN installments i ON i.id=a.installment_id WHERE a.payment_id=? ORDER BY i.due_date,i.id', [p.id]); res.json({ ...p, allocations }); });
r.post('/payments', admin, async (req, res) => { const b = req.body; confirm(b); const customer = id(b.customer_id), amount = f.cents(b.amount), day = f.date(b.payment_date), method = b.method, key = f.text(b.request_key, 100, true), ext = f.text(b.external_ref || '', 150) || null, notes = f.text(b.notes || '', 500), expected = f.integer(b.expected_balance_cents, 1, Number.MAX_SAFE_INTEGER), mode = b.mode; if (!payMethods.includes(method) || day > f.today())
    f.fail('Invalid payment method or date.'); if (method !== 'Cash' && !ext)
    f.fail('Enter the manually verified payment reference.'); if (!Array.isArray(b.installment_ids) || !b.installment_ids.length || b.installment_ids.length > 1000)
    f.fail('Select installments.'); const selected = b.installment_ids.map(id).sort((a, b) => a - b); if (new Set(selected).size !== selected.length)
    f.fail('Duplicate installment selection.'); const requestHash = digest({ customer, amount, day, method, ext, notes, selected, expected, mode }); const p = await tx(async (c) => { await lockCustomer(c, customer); const [existing] = await rows(c, 'SELECT * FROM payment_transactions WHERE request_key=?', [key]); if (existing) {
    if (existing.customer_id !== customer || existing.request_hash !== requestHash)
        f.fail('Request key already used.', 409);
    return existing;
} await refreshCustomer(c, customer); const all = await rows(c, "SELECT i.*,d.released_date FROM installments i JOIN debts d ON d.id=i.debt_id WHERE d.customer_id=? AND d.status='active' ORDER BY i.due_date,i.id FOR UPDATE", [customer]); const allocations = f.planPayment(all, selected, amount, day, expected, mode); const ref = 'DL-' + crypto.randomUUID(); const v = await rows(c, 'INSERT INTO payment_transactions(reference,request_key,request_hash,customer_id,amount_cents,payment_date,method,external_ref,notes,confirmed_by) VALUES(?,?,?,?,?,?,?,?,?,?)', [ref, key, requestHash, customer, amount, day, method, ext, notes, actor(req)]); const debts = new Set(); for (const a of allocations) {
    const i = a.installment;
    await rows(c, 'INSERT INTO payment_allocations(payment_id,installment_id,principal_cents,interest_cents,penalty_cents) VALUES(?,?,?,?,?)', [v.insertId, i.id, a.principal_cents, a.interest_cents, a.penalty_cents]);
    await rows(c, 'UPDATE installments SET principal_paid=principal_paid+?,interest_paid=interest_paid+?,penalty_paid=penalty_paid+?,last_paid_date=? WHERE id=?', [a.principal_cents, a.interest_cents, a.penalty_cents, day, i.id]);
    debts.add(i.debt_id);
} for (const k of debts)
    await refreshDebt(c, k); await audit(c, actor(req), 'payment_confirmed', v.insertId, { ref, amount, selected, method, day }); await notify(c, customer, 'payment:' + v.insertId, `Payment confirmed. Receipt ${ref}.`); return { id: v.insertId, reference: ref }; }); res.status(201).json({ id: p.id, reference: p.reference, message: 'Payment confirmed.' }); });
r.post('/payments/:id/reverse', admin, async (req, res) => { const k = id(req.params.id), b = req.body; confirm(b); const reason = f.text(b.reason, 500, true); await tx(async (c) => { let [p] = await rows(c, 'SELECT * FROM payment_transactions WHERE id=?', [k]); if (!p)
    f.fail('Payment not found.', 404); if (p.legacy_payment_id)
    f.fail('Imported historical payments cannot be reversed in this interface.'); await lockCustomer(c, p.customer_id); [p] = await rows(c, 'SELECT * FROM payment_transactions WHERE id=? FOR UPDATE', [k]); if (p.reversed_at)
    f.fail('Payment already reversed.', 409); const a = await rows(c, 'SELECT a.*,i.debt_id FROM payment_allocations a JOIN installments i ON i.id=a.installment_id WHERE a.payment_id=?', [k]); await rows(c, 'UPDATE payment_transactions SET reversed_at=UTC_TIMESTAMP(),reversal_reason=? WHERE id=?', [reason, k]); for (const x of a) {
    const [latest] = await rows(c, 'SELECT MAX(p.payment_date) last_date FROM payment_allocations a JOIN payment_transactions p ON p.id=a.payment_id WHERE a.installment_id=? AND p.reversed_at IS NULL', [x.installment_id]);
    await rows(c, 'UPDATE installments SET principal_paid=principal_paid-?,interest_paid=interest_paid-?,penalty_paid=penalty_paid-?,last_paid_date=? WHERE id=?', [x.principal_cents, x.interest_cents, x.penalty_cents, latest.last_date, x.installment_id]);
} for (const d of new Set(a.map(x => x.debt_id)))
    await refreshDebt(c, d); await refreshCustomer(c, p.customer_id); await audit(c, actor(req), 'payment_reversed', k, { reason }); await notify(c, p.customer_id, 'reversed:' + k, `Receipt ${p.reference} reversed: ${reason}`); }); res.json({ message: 'Payment reversed.' }); });
r.get('/notifications', async (req, res) => { await refreshAll(own(req)); const s = scoped(req, 'n'); res.json(await rows(db, 'SELECT n.*,c.full_name FROM notifications n JOIN customers c ON c.id=n.customer_id' + s.sql + ' ORDER BY n.id DESC LIMIT 200', s.params)); });
r.post('/notifications/:id/read', async (req, res) => { const k = id(req.params.id); const [n] = await rows(db, 'SELECT * FROM notifications WHERE id=?', [k]); if (!n)
    f.fail('Notification not found.', 404); access(req, n.customer_id); if (!own(req))
    f.fail('Only customers mark their notifications read.', 403); await rows(db, 'UPDATE notifications SET read_at=COALESCE(read_at,UTC_TIMESTAMP()) WHERE id=?', [k]); res.json({ message: 'Notification read.' }); });
r.get('/audit', admin, async (req, res) => res.json(await rows(db, 'SELECT a.*,u.username FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.id DESC LIMIT 1000')));
r.get('/legacy', admin, async (req, res) => res.json({ credits: await rows(db, 'SELECT * FROM credit_transactions ORDER BY id'), payments: await rows(db, 'SELECT * FROM payments ORDER BY id') }));
module.exports = r;
