/**
 * routes/admin.js
 * ────────────────────────────────────────────────
 * Protected admin endpoints.
 * Every route here is gated by requireAdmin middleware
 * attached at the router level in server.js.
 */

const { Router } = require('express');
const store = require('../store/memstore');

const router = Router();

// POST /admin/api/jobs — bulk-load jobs from JSON body
router.post('/jobs', (req, res) => {
  try {
    const { jobs } = req.body;

    if (!jobs || !Array.isArray(jobs)) {
      return res.status(400).json({
        error: 'Request body must contain a "jobs" array.',
        example: {
          jobs: [
            {
              title: 'Senior Node.js Developer',
              company: 'Acme Corp',
              location: 'Remote',
              type: 'full-time',
              salary: '$120k–$160k',
              description: 'Build secure APIs…',
              tags: ['node', 'security', 'api'],
            },
          ],
        },
      });
    }

    const count = store.loadJobs(jobs);
    const stats = store.getStats();

    res.json({ loaded: count, vault: stats });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load jobs', detail: err.message });
  }
});

// DELETE /admin/api/jobs/:id — remove a single job
router.delete('/jobs/:id', (req, res) => {
  const ok = store.deleteJob(req.params.id);
  res.json({ deleted: ok });
});

// DELETE /admin/api/jobs — purge everything
router.delete('/jobs', (req, res) => {
  store.purgeAll();
  res.json({ purged: true, vault: store.getStats() });
});

// POST /admin/api/rotate-keys — rotate encryption & re-encrypt
router.post('/rotate-keys', (req, res) => {
  try {
    const result = store.reEncryptAll();
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ error: 'Key rotation failed', detail: err.message });
  }
});

// GET /admin/api/stats — vault stats
router.get('/stats', (req, res) => {
  res.json(store.getStats());
});

module.exports = router;
