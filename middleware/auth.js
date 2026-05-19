/**
 * middleware/auth.js
 * ────────────────────────────────────────────────
 * Generates a one-time admin UUID at startup.
 * The UUID is printed ONLY to the server console —
 * it is the sole authentication credential for the
 * admin dashboard.
 *
 * Admin routes must send the token via:
 *   • Header:  X-Admin-Token: <uuid>
 *   • Cookie:  admin_token=<uuid>
 *   • Query:   ?token=<uuid>  (initial login only)
 */

const crypto = require('node:crypto');

// ── One-time token, lives in memory only ──
const ADMIN_TOKEN = crypto.randomUUID();
let _printed = false;

function printToken() {
  if (_printed) return;
  _printed = true;

  const line = '═'.repeat(60);
  console.log('');
  console.log(`  ╔${line}╗`);
  console.log(`  ║  🔐  ADMIN ACCESS TOKEN  (this launch only)              ║`);
  console.log(`  ║                                                            ║`);
  console.log(`  ║  ${ADMIN_TOKEN}                ║`);
  console.log(`  ║                                                            ║`);
  console.log(`  ║  Paste this in the admin login prompt to authenticate.     ║`);
  console.log(`  ║  Token rotates on every restart — never stored on disk.    ║`);
  console.log(`  ╚${line}╝`);
  console.log('');
}

/**
 * Express middleware — blocks requests without a valid token.
 */
function requireAdmin(req, res, next) {
  const token =
    req.headers['x-admin-token'] ||
    req.cookies?.admin_token     ||
    req.query?.token;

  if (token === ADMIN_TOKEN) {
    return next();
  }

  return res.status(401).json({
    error: 'Unauthorized',
    message: 'Valid admin token required.',
  });
}

/**
 * Login endpoint handler — validates the token once,
 * sets a secure httpOnly cookie so subsequent requests
 * don't need to resend it manually.
 */
function loginHandler(req, res) {
  const { token } = req.body || {};

  if (token === ADMIN_TOKEN) {
    res.cookie('admin_token', ADMIN_TOKEN, {
      httpOnly: true,
      sameSite: 'strict',
      maxAge: 1000 * 60 * 60 * 4, // 4 hours
    });
    return res.json({ ok: true });
  }

  return res.status(401).json({ error: 'Invalid token' });
}

function getToken() {
  return ADMIN_TOKEN;
}

module.exports = { printToken, requireAdmin, loginHandler, getToken };
