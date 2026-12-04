const crypto = require('node:crypto');
const { db, rows } = require('../services/store');
const hash = t => crypto.createHash('sha256').update(t).digest('hex');
const tokenOf = req => (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('debtlisto_session='))?.slice(18);
const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: require('../config/runtime').production() || process.env.COOKIE_SECURE === 'true', path: '/api', maxAge: 8 * 3600000 };
async function authenticate(req, res, next) { try {
    const t = tokenOf(req);
    if (!t || !/^\w{64}$/.test(t))
        return res.status(401).json({ message: 'Please log in.' });
    const [u] = await rows(db, "SELECT u.id,u.username,u.role,u.customer_id,c.full_name,CASE WHEN u.role='admin' THEN ap.image_version ELSE cp.image_version END photo_version FROM sessions s JOIN users u ON u.id=s.user_id LEFT JOIN customers c ON c.id=u.customer_id LEFT JOIN customer_photos cp ON cp.customer_id=u.customer_id LEFT JOIN admin_photos ap ON ap.user_id=u.id WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP() AND u.status='active'", [hash(t)]);
    if (!u || (u.role === 'customer' && !u.customer_id))
        return res.status(401).json({ message: 'Session expired or account unavailable.' });
    req.user = u;
    next();
}
catch (e) {
    next(e);
} }
const allowRoles = (...roles) => (req, res, next) => roles.includes(req.user?.role) ? next() : res.status(403).json({ message: 'Access denied.' });
module.exports = { authenticate, allowRoles, hash, tokenOf, cookieOptions };
