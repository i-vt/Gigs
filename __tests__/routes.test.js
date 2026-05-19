/**
 * __tests__/routes.test.js
 * Tests for public and admin route handlers
 *
 * We test by spinning up an actual express app with the routes
 * and making HTTP requests via node's http module.
 */

const http = require('http');
const express = require('express');

let app, server, store, auth;
const PORT = 4444;

function request(method, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: 'localhost',
      port: PORT,
      path,
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
    };
    const req = http.request(opts, res => {
      let data = '';
      res.on('data', c => (data += c));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

beforeAll(done => {
  jest.resetModules();
  store = require('../store/memstore');
  auth = require('../middleware/auth');
  const cookieParser = require('../middleware/cookie-parser');
  const publicRoutes = require('../routes/public');
  const adminRoutes = require('../routes/admin');

  app = express();
  app.use(express.json());
  app.use(cookieParser);
  app.use('/api', publicRoutes);
  app.post('/admin/api/login', auth.loginHandler);
  app.use('/admin/api', auth.requireAdmin, adminRoutes);

  server = app.listen(PORT, done);
});

afterAll(done => {
  server.close(done);
});

beforeEach(() => {
  store.purgeAll();
});

const TOKEN = () => auth.getToken();
const authHeaders = () => ({ 'X-Admin-Token': TOKEN() });

describe('Public Routes', () => {

  describe('GET /api/jobs', () => {
    test('returns empty list initially', async () => {
      const r = await request('GET', '/api/jobs');
      expect(r.status).toBe(200);
      expect(r.body.count).toBe(0);
      expect(r.body.jobs).toEqual([]);
    });

    test('returns loaded jobs', async () => {
      store.loadJobs([
        { title: 'Job A', company: 'Co A', location: 'Remote', type: 'full-time' },
        { title: 'Job B', company: 'Co B', location: 'NYC', type: 'contract' },
      ]);
      const r = await request('GET', '/api/jobs');
      expect(r.status).toBe(200);
      expect(r.body.count).toBe(2);
    });

    test('search via ?q= parameter', async () => {
      store.loadJobs([
        { title: 'Python Developer', company: 'A' },
        { title: 'Go Developer', company: 'B' },
      ]);
      const r = await request('GET', '/api/jobs?q=Python');
      expect(r.body.count).toBe(1);
      expect(r.body.jobs[0].title).toContain('Python');
    });

    test('filter via ?type= parameter', async () => {
      store.loadJobs([
        { title: 'A', company: 'X', type: 'contract' },
        { title: 'B', company: 'Y', type: 'full-time' },
        { title: 'C', company: 'Z', type: 'contract' },
      ]);
      const r = await request('GET', '/api/jobs?type=contract');
      expect(r.body.count).toBe(2);
    });

    test('returns sanitised job objects (no internal fields leaking)', async () => {
      store.loadJobs([{ title: 'Safe', company: 'Co', location: 'Here' }]);
      const r = await request('GET', '/api/jobs');
      const job = r.body.jobs[0];
      const allowedKeys = ['id', 'title', 'company', 'location', 'type', 'salary', 'description', 'tags', 'postedAt'];
      Object.keys(job).forEach(key => {
        expect(allowedKeys).toContain(key);
      });
    });
  });

  describe('GET /api/jobs/:id', () => {
    test('returns a specific job', async () => {
      store.loadJobs([{ id: 'test-id', title: 'Specific Job', company: 'TestCo' }]);
      const r = await request('GET', '/api/jobs/test-id');
      expect(r.status).toBe(200);
      expect(r.body.title).toBe('Specific Job');
    });

    test('returns 404 for unknown id', async () => {
      const r = await request('GET', '/api/jobs/nonexistent');
      expect(r.status).toBe(404);
      expect(r.body.error).toBe('Job not found');
    });
  });
});

describe('Admin Routes', () => {

  describe('POST /admin/api/login', () => {
    test('accepts valid token', async () => {
      const r = await request('POST', '/admin/api/login', { token: TOKEN() });
      expect(r.status).toBe(200);
      expect(r.body.ok).toBe(true);
    });

    test('rejects invalid token', async () => {
      const r = await request('POST', '/admin/api/login', { token: 'wrong' });
      expect(r.status).toBe(401);
    });
  });

  describe('Authentication gate', () => {
    test('blocks unauthenticated requests to admin API', async () => {
      const r = await request('GET', '/admin/api/stats');
      expect(r.status).toBe(401);
    });

    test('allows authenticated requests', async () => {
      const r = await request('GET', '/admin/api/stats', null, authHeaders());
      expect(r.status).toBe(200);
    });
  });

  describe('POST /admin/api/jobs', () => {
    test('loads jobs into vault', async () => {
      const r = await request(
        'POST',
        '/admin/api/jobs',
        { jobs: [{ title: 'Loaded', company: 'Admin' }] },
        authHeaders()
      );
      expect(r.status).toBe(200);
      expect(r.body.loaded).toBe(1);
      expect(r.body.vault.jobsInVault).toBe(1);
    });

    test('rejects missing jobs array', async () => {
      const r = await request('POST', '/admin/api/jobs', { wrong: 'shape' }, authHeaders());
      expect(r.status).toBe(400);
      expect(r.body.error).toBeDefined();
    });

    test('rejects non-array jobs', async () => {
      const r = await request('POST', '/admin/api/jobs', { jobs: 'not-array' }, authHeaders());
      expect(r.status).toBe(400);
    });
  });

  describe('DELETE /admin/api/jobs/:id', () => {
    test('deletes a specific job', async () => {
      store.loadJobs([{ id: 'del-target', title: 'Delete Me' }]);
      const r = await request('DELETE', '/admin/api/jobs/del-target', null, authHeaders());
      expect(r.status).toBe(200);
      expect(r.body.deleted).toBe(true);
      expect(store.getJob('del-target')).toBeNull();
    });
  });

  describe('DELETE /admin/api/jobs', () => {
    test('purges all jobs', async () => {
      store.loadJobs([{ title: 'A' }, { title: 'B' }]);
      const r = await request('DELETE', '/admin/api/jobs', null, authHeaders());
      expect(r.status).toBe(200);
      expect(r.body.purged).toBe(true);
      expect(store.getAllJobs()).toEqual([]);
    });
  });

  describe('POST /admin/api/rotate-keys', () => {
    test('rotates encryption keys and re-encrypts', async () => {
      store.loadJobs([{ title: 'Survive' }]);
      const r = await request('POST', '/admin/api/rotate-keys', null, authHeaders());
      expect(r.status).toBe(200);
      expect(r.body.ok).toBe(true);
      expect(r.body.reEncrypted).toBe(1);
      // Data survives
      expect(store.getAllJobs()[0].title).toBe('Survive');
    });
  });

  describe('GET /admin/api/stats', () => {
    test('returns vault statistics', async () => {
      store.loadJobs([{ title: 'A' }, { title: 'B' }]);
      const r = await request('GET', '/admin/api/stats', null, authHeaders());
      expect(r.status).toBe(200);
      expect(r.body.jobsInVault).toBe(2);
      expect(r.body.totalLoaded).toBe(2);
      expect(r.body.launchEpoch).toBeGreaterThan(0);
    });
  });
});
