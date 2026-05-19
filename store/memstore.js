/**
 * store/memstore.js
 * ────────────────────────────────────────────────
 * Pure in-memory job store.  Every record is held as
 * an encrypted blob via crypto/engine.  Nothing is
 * ever serialised to disk, temp files, or logs.
 *
 * Shape of a decrypted job:
 *   { id, title, company, location, type, salary, description, tags[], postedAt }
 */

const { encrypt, decrypt, rotateKey, getLaunchEpoch } = require('../crypto/engine');
const crypto = require('node:crypto');

// ── The vault: Map<jobId, encryptedBlob> ──
const _vault = new Map();

// ── Metadata counters (non-sensitive, unencrypted) ──
let _stats = { totalLoaded: 0, lastLoadedAt: null };

/**
 * Insert or replace a batch of jobs.
 * `jobs` is an array of plain objects.
 * Returns the count of jobs stored.
 */
function loadJobs(jobs) {
  if (!Array.isArray(jobs)) throw new TypeError('jobs must be an array');

  for (const job of jobs) {
    const id = job.id || crypto.randomUUID();
    const record = {
      ...job,
      id,
      postedAt: job.postedAt || new Date().toISOString(),
    };
    _vault.set(id, encrypt(record));
  }

  _stats.totalLoaded += jobs.length;
  _stats.lastLoadedAt = new Date().toISOString();

  return jobs.length;
}

/**
 * Return all jobs, decrypted, sorted newest-first.
 */
function getAllJobs() {
  const jobs = [];
  for (const blob of _vault.values()) {
    try {
      jobs.push(decrypt(blob));
    } catch {
      // skip stale-key records silently
    }
  }
  return jobs.sort((a, b) => new Date(b.postedAt) - new Date(a.postedAt));
}

/**
 * Single job by ID.
 */
function getJob(id) {
  const blob = _vault.get(id);
  if (!blob) return null;
  return decrypt(blob);
}

/**
 * Search jobs by keyword across title, company, description, tags.
 */
function searchJobs(query) {
  const q = query.toLowerCase();
  return getAllJobs().filter(j => {
    const haystack = [j.title, j.company, j.description, ...(j.tags || [])]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

/**
 * Filter by type (full-time, contract, freelance, etc.)
 */
function filterByType(type) {
  return getAllJobs().filter(j => j.type && j.type.toLowerCase() === type.toLowerCase());
}

/**
 * Delete a job by ID.
 */
function deleteJob(id) {
  return _vault.delete(id);
}

/**
 * Wipe the entire vault.
 */
function purgeAll() {
  _vault.clear();
  _stats = { totalLoaded: 0, lastLoadedAt: null };
}

/**
 * Rotate encryption key and re-encrypt every record.
 */
function reEncryptAll() {
  const jobs = getAllJobs();       // decrypt with old key
  const newEpoch = rotateKey();   // rotate to new key
  _vault.clear();

  for (const job of jobs) {
    _vault.set(job.id, encrypt(job));  // re-encrypt with new key
  }

  return { reEncrypted: jobs.length, epoch: newEpoch };
}

function getStats() {
  return {
    jobsInVault: _vault.size,
    totalLoaded: _stats.totalLoaded,
    lastLoadedAt: _stats.lastLoadedAt,
    launchEpoch: getLaunchEpoch(),
  };
}

module.exports = {
  loadJobs,
  getAllJobs,
  getJob,
  searchJobs,
  filterByType,
  deleteJob,
  purgeAll,
  reEncryptAll,
  getStats,
};
