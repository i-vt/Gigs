/**
 * middleware/cookie-parser.js
 * ────────────────────────────────────────────────
 * Minimal cookie parser.  Avoids pulling in the
 * `cookie-parser` npm package for a single feature.
 * Populates req.cookies as a plain object.
 */

function cookieParser(req, res, next) {
  req.cookies = {};

  const header = req.headers.cookie;
  if (!header) return next();

  header.split(';').forEach(pair => {
    const idx = pair.indexOf('=');
    if (idx < 0) return;
    const key = pair.substring(0, idx).trim();
    const val = decodeURIComponent(pair.substring(idx + 1).trim());
    req.cookies[key] = val;
  });

  next();
}

module.exports = cookieParser;
