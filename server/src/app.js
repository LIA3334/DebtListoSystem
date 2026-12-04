require('dotenv').config();
const express = require('express'), cors = require('cors');
const path = require('node:path');
const { db, rows, refreshAll } = require('./services/store');
const app = express();
const { allowedOrigins } = require('./config/runtime');
const origins = allowedOrigins();
if (process.env.RENDER === 'true') app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((req, res, next) => { res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' }); if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && (req.headers.origin && !origins.includes(req.headers.origin) || !req.is('application/json')))
    return res.status(403).json({ message: 'Untrusted origin or content type.' }); next(); });
app.use(cors({ origin: origins, credentials: true }));
const { imageRequest } = require('./services/images');
const normalJson = express.json({ limit: '64kb' }), imageJson = express.json({ limit: '3mb' });
app.use((req,res,next) => (imageRequest(req.method,req.path) ? imageJson : normalJson)(req,res,next));
app.get('/api/health', async (req, res) => { try {
    await rows(db, 'SELECT 1');
    await rows(db, "SELECT name FROM migration_log WHERE name='legacy-v2'").then(x => { if (!x.length)
        throw Error('migration required'); });
    await rows(db, 'SELECT customer_id FROM customer_photos LIMIT 0');
    await rows(db, 'SELECT product_id FROM product_photos LIMIT 0');
    await rows(db, 'SELECT user_id FROM admin_photos LIMIT 0');
    res.json({ status: 'ok', database: 'connected' });
}
catch (e) {
    res.status(503).json({ message: 'Database unavailable or schema initialization required.' });
} });
app.use('/api/auth', require('./routes/auth'));
app.use('/api', require('./routes/system'));
app.use('/api', (req, res) => res.status(404).json({ message: 'Endpoint not found.' }));
app.use(express.static(path.resolve(__dirname, '../../client/dist')));
app.use((err, req, res, next) => { if (res.headersSent)
    return next(err); if (err.code === 'ER_DUP_ENTRY')
    return res.status(409).json({ message: 'Duplicate record or transaction reference.' }); if (err.status >= 400 && err.status < 500)
    return res.status(err.status).json({ message: err.message }); console.error(err.code || err.message); res.status(500).json({ message: 'Unexpected server error. Check server logs.' }); });
function start() {
    const port = Number(process.env.PORT || 5000);
    const server = app.listen(port, '0.0.0.0', () => console.log('DebtListo API on port ' + port));
    let running = false;
    async function tick() { if (running)
        return; running = true; try {
        await refreshAll();
        await rows(db, 'DELETE FROM sessions WHERE expires_at<=UTC_TIMESTAMP()');
    }
    catch (e) {
        console.error('Maintenance:', e.code || e.message);
    }
    finally {
        running = false;
    } }
    tick();
    const timer = setInterval(tick, 60000);
    timer.unref();
    const shutdown = () => { clearInterval(timer); server.close(() => db.end().finally(() => process.exit(0))); setTimeout(() => process.exit(1), 10000).unref(); };
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
    return server;
}
if (require.main === module) start();
module.exports = app;
module.exports.start = start;
