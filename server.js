/**
 * server.js
 * ────────────────────────────────────────────────
 * Entry point for the Gigs job board.
 *
 * Security invariants:
 *   • All job data lives ONLY in encrypted process memory
 *   • AES-256-GCM key is generated fresh on every launch
 *   • Admin UUID token is generated per-launch, shown only in console
 *   • Nothing is written to disk — no logs, no temp files, no sessions
 *   • Cookie-based admin sessions are httpOnly + sameSite strict
 */

const express    = require('express');
const path       = require('path');
const cookieParser = require('./middleware/cookie-parser');
const { printToken, requireAdmin, loginHandler } = require('./middleware/auth');
const publicRoutes = require('./routes/public');
const adminRoutes  = require('./routes/admin');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ──
app.use(express.json({ limit: '5mb' }));
app.use(cookieParser);

// ── Disable disk-touching headers & features ──
app.disable('etag');
app.disable('x-powered-by');
app.set('trust proxy', false);

// ── Public routes ──
app.use('/api', publicRoutes);

// ── Public UI ──
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'public.html'));
});

// ── Admin UI ──
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'admin.html'));
});

// ── Admin API (protected) ──
app.post('/admin/api/login', loginHandler);
app.use('/admin/api', requireAdmin, adminRoutes);

// ── 404 ──
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// ── Start ──
app.listen(PORT, () => {
  console.log('');
  console.log(`  ▸ gigs. job board running on http://localhost:${PORT}`);
  console.log(`  ▸ Admin dashboard:           http://localhost:${PORT}/admin`);
  console.log(`  ▸ Public board:               http://localhost:${PORT}`);
  console.log('');
  console.log('  ▸ Encryption:  AES-256-GCM (fresh key this launch)');
  console.log('  ▸ Disk writes: NONE — all data is in-memory only');
  console.log('');

  printToken();
});
