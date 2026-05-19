/**
 * crypto/engine.js
 * ────────────────────────────────────────────────
 * Generates a fresh AES-256 key + IV on every launch.
 * Nothing is persisted — keys live only in process memory.
 * Uses AES-256-GCM for authenticated encryption.
 */

const crypto = require('node:crypto');

const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;           // 256 bits
const IV_BYTES  = 16;           // 128-bit IV

// ── Fresh key material generated at require()-time ──
let _key = crypto.randomBytes(KEY_BYTES);
let _launchEpoch = Date.now();

function _deriveIV() {
  // Derive a deterministic-per-session IV seed from the key,
  // but each encrypt() call still gets a unique random IV.
  return crypto.randomBytes(IV_BYTES);
}

/**
 * Encrypt an arbitrary JS value (serialised to JSON).
 * Returns an opaque object that can only be decrypted
 * with the current in-memory key.
 */
function encrypt(plainObj) {
  const iv     = _deriveIV();
  const cipher = crypto.createCipheriv(ALGORITHM, _key, iv);
  const json   = JSON.stringify(plainObj);

  let encrypted = cipher.update(json, 'utf8', 'hex');
  encrypted    += cipher.final('hex');

  const authTag = cipher.getAuthTag();

  return {
    ct:  encrypted,         // ciphertext
    iv:  iv.toString('hex'),
    tag: authTag.toString('hex'),
    ts:  _launchEpoch,      // ties blob to this launch's key
  };
}

/**
 * Decrypt an opaque blob produced by encrypt().
 * Throws if the blob was encrypted with a different key
 * (i.e. a previous launch).
 */
function decrypt(blob) {
  if (blob.ts !== _launchEpoch) {
    throw new Error('STALE_KEY: encrypted with a previous launch key');
  }

  const iv      = Buffer.from(blob.iv, 'hex');
  const authTag = Buffer.from(blob.tag, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, _key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(blob.ct, 'hex', 'utf8');
  decrypted    += decipher.final('utf8');

  return JSON.parse(decrypted);
}

/**
 * Rotate the key mid-session (manual trigger).
 * Re-encrypts nothing — the store must call reEncryptAll().
 */
function rotateKey() {
  _key = crypto.randomBytes(KEY_BYTES);
  _launchEpoch = Date.now();
  return _launchEpoch;
}

function getLaunchEpoch() {
  return _launchEpoch;
}

module.exports = { encrypt, decrypt, rotateKey, getLaunchEpoch };
