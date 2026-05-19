/**
 * routes/public.js
 * ────────────────────────────────────────────────
 * Public-facing API endpoints.
 * No authentication required. Read-only access to
 * decrypted job listings.
 */

const { Router } = require('express');
const store = require('../store/memstore');

const router = Router();

// GET /api/jobs — list all jobs (with optional ?q= search & ?type= filter)
router.get('/jobs', (req, res) => {
  try {
    const { q, type } = req.query;

    let jobs;
    if (q)    jobs = store.searchJobs(q);
    else if (type) jobs = store.filterByType(type);
    else           jobs = store.getAllJobs();

    // Strip internal fields before sending to public
    const sanitised = jobs.map(j => ({
      id:          j.id,
      title:       j.title,
      company:     j.company,
      location:    j.location,
      type:        j.type,
      salary:      j.salary,
      description: j.description,
      tags:        j.tags,
      postedAt:    j.postedAt,
    }));

    res.json({ count: sanitised.length, jobs: sanitised });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve jobs' });
  }
});

// GET /api/jobs/:id — single job detail
router.get('/jobs/:id', (req, res) => {
  try {
    const job = store.getJob(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    res.json(job);
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve job' });
  }
});

module.exports = router;
