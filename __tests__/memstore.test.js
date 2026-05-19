/**
 * __tests__/memstore.test.js
 * Tests for the in-memory encrypted job store
 */

let store;

beforeEach(() => {
  jest.resetModules();
  store = require('../store/memstore');
});

const sampleJobs = [
  {
    title: 'Senior Node.js Developer',
    company: 'Acme Corp',
    location: 'Remote',
    type: 'full-time',
    salary: '$150k',
    description: 'Build scalable APIs and microservices.',
    tags: ['node', 'api', 'microservices'],
  },
  {
    title: 'React Frontend Engineer',
    company: 'PixelForge',
    location: 'San Francisco, CA',
    type: 'contract',
    salary: '$120/hr',
    description: 'Create beautiful user interfaces with React and TypeScript.',
    tags: ['react', 'typescript', 'frontend'],
  },
  {
    title: 'DevOps Freelancer',
    company: 'CloudBase',
    location: 'Berlin, DE',
    type: 'freelance',
    salary: '$100/hr',
    description: 'Set up Kubernetes clusters and CI/CD pipelines.',
    tags: ['kubernetes', 'devops', 'terraform'],
  },
];

describe('store/memstore', () => {

  // ── loadJobs ──

  describe('loadJobs()', () => {
    test('loads an array of jobs and returns count', () => {
      const count = store.loadJobs(sampleJobs);
      expect(count).toBe(3);
    });

    test('throws on non-array input', () => {
      expect(() => store.loadJobs('not an array')).toThrow(TypeError);
      expect(() => store.loadJobs(null)).toThrow(TypeError);
      expect(() => store.loadJobs(42)).toThrow(TypeError);
    });

    test('assigns UUIDs to jobs without ids', () => {
      store.loadJobs([{ title: 'Test' }]);
      const jobs = store.getAllJobs();
      expect(jobs[0].id).toBeDefined();
      expect(jobs[0].id.length).toBeGreaterThan(0);
    });

    test('preserves provided ids', () => {
      store.loadJobs([{ id: 'custom-123', title: 'Custom ID Job' }]);
      const job = store.getJob('custom-123');
      expect(job).not.toBeNull();
      expect(job.title).toBe('Custom ID Job');
    });

    test('assigns postedAt timestamp if missing', () => {
      store.loadJobs([{ title: 'No Date' }]);
      const jobs = store.getAllJobs();
      expect(jobs[0].postedAt).toBeDefined();
      expect(new Date(jobs[0].postedAt).getTime()).toBeGreaterThan(0);
    });

    test('preserves provided postedAt', () => {
      const ts = '2024-01-15T10:00:00.000Z';
      store.loadJobs([{ title: 'Dated', postedAt: ts }]);
      const jobs = store.getAllJobs();
      expect(jobs[0].postedAt).toBe(ts);
    });

    test('accumulates jobs across multiple loads', () => {
      store.loadJobs([sampleJobs[0]]);
      store.loadJobs([sampleJobs[1]]);
      store.loadJobs([sampleJobs[2]]);
      expect(store.getAllJobs().length).toBe(3);
    });

    test('loading with same id overwrites the previous entry', () => {
      store.loadJobs([{ id: 'dup', title: 'Original' }]);
      store.loadJobs([{ id: 'dup', title: 'Overwritten' }]);
      const job = store.getJob('dup');
      expect(job.title).toBe('Overwritten');
      // Vault size should still be 1
      expect(store.getStats().jobsInVault).toBe(1);
    });
  });

  // ── getAllJobs ──

  describe('getAllJobs()', () => {
    test('returns empty array when vault is empty', () => {
      expect(store.getAllJobs()).toEqual([]);
    });

    test('returns all loaded jobs decrypted', () => {
      store.loadJobs(sampleJobs);
      const jobs = store.getAllJobs();
      expect(jobs.length).toBe(3);
      expect(jobs.map(j => j.title)).toEqual(
        expect.arrayContaining([
          'Senior Node.js Developer',
          'React Frontend Engineer',
          'DevOps Freelancer',
        ])
      );
    });

    test('returns jobs sorted newest-first', () => {
      store.loadJobs([
        { id: 'old', title: 'Old', postedAt: '2023-01-01T00:00:00Z' },
        { id: 'new', title: 'New', postedAt: '2025-06-01T00:00:00Z' },
        { id: 'mid', title: 'Mid', postedAt: '2024-06-01T00:00:00Z' },
      ]);
      const jobs = store.getAllJobs();
      expect(jobs[0].title).toBe('New');
      expect(jobs[1].title).toBe('Mid');
      expect(jobs[2].title).toBe('Old');
    });

    test('returns deep copies (modifying result does not affect vault)', () => {
      store.loadJobs([{ id: 'immutable', title: 'Original' }]);
      const jobs = store.getAllJobs();
      jobs[0].title = 'Modified';
      const fresh = store.getJob('immutable');
      expect(fresh.title).toBe('Original');
    });
  });

  // ── getJob ──

  describe('getJob()', () => {
    test('returns null for non-existent id', () => {
      expect(store.getJob('does-not-exist')).toBeNull();
    });

    test('returns the correct job by id', () => {
      store.loadJobs([{ id: 'target', title: 'Target Job', company: 'Co' }]);
      const job = store.getJob('target');
      expect(job.title).toBe('Target Job');
      expect(job.company).toBe('Co');
    });
  });

  // ── searchJobs ──

  describe('searchJobs()', () => {
    beforeEach(() => {
      store.loadJobs(sampleJobs);
    });

    test('finds jobs by title keyword', () => {
      const results = store.searchJobs('Node');
      expect(results.length).toBe(1);
      expect(results[0].title).toContain('Node');
    });

    test('finds jobs by company name', () => {
      const results = store.searchJobs('PixelForge');
      expect(results.length).toBe(1);
      expect(results[0].company).toBe('PixelForge');
    });

    test('finds jobs by description keyword', () => {
      const results = store.searchJobs('Kubernetes');
      expect(results.length).toBe(1);
    });

    test('finds jobs by tag', () => {
      const results = store.searchJobs('typescript');
      expect(results.length).toBe(1);
      expect(results[0].tags).toContain('typescript');
    });

    test('search is case-insensitive', () => {
      expect(store.searchJobs('NODE').length).toBe(1);
      expect(store.searchJobs('node').length).toBe(1);
      expect(store.searchJobs('NoDE').length).toBe(1);
    });

    test('returns empty array for no matches', () => {
      expect(store.searchJobs('quantum-blockchain')).toEqual([]);
    });

    test('partial match works', () => {
      const results = store.searchJobs('micro');
      expect(results.length).toBe(1); // microservices
    });
  });

  // ── filterByType ──

  describe('filterByType()', () => {
    beforeEach(() => {
      store.loadJobs(sampleJobs);
    });

    test('filters full-time jobs', () => {
      const results = store.filterByType('full-time');
      expect(results.length).toBe(1);
      expect(results[0].type).toBe('full-time');
    });

    test('filters contract jobs', () => {
      const results = store.filterByType('contract');
      expect(results.length).toBe(1);
      expect(results[0].type).toBe('contract');
    });

    test('filter is case-insensitive', () => {
      expect(store.filterByType('FULL-TIME').length).toBe(1);
      expect(store.filterByType('Full-Time').length).toBe(1);
    });

    test('returns empty for unknown type', () => {
      expect(store.filterByType('internship')).toEqual([]);
    });
  });

  // ── deleteJob ──

  describe('deleteJob()', () => {
    test('deletes an existing job and returns true', () => {
      store.loadJobs([{ id: 'del-me', title: 'Delete Me' }]);
      expect(store.deleteJob('del-me')).toBe(true);
      expect(store.getJob('del-me')).toBeNull();
    });

    test('returns false for non-existent id', () => {
      expect(store.deleteJob('ghost')).toBe(false);
    });

    test('does not affect other jobs', () => {
      store.loadJobs([
        { id: 'keep', title: 'Keep' },
        { id: 'remove', title: 'Remove' },
      ]);
      store.deleteJob('remove');
      expect(store.getAllJobs().length).toBe(1);
      expect(store.getJob('keep')).not.toBeNull();
    });
  });

  // ── purgeAll ──

  describe('purgeAll()', () => {
    test('removes all jobs from vault', () => {
      store.loadJobs(sampleJobs);
      expect(store.getAllJobs().length).toBe(3);
      store.purgeAll();
      expect(store.getAllJobs()).toEqual([]);
    });

    test('resets stats', () => {
      store.loadJobs(sampleJobs);
      store.purgeAll();
      const stats = store.getStats();
      expect(stats.jobsInVault).toBe(0);
      expect(stats.totalLoaded).toBe(0);
      expect(stats.lastLoadedAt).toBeNull();
    });
  });

  // ── reEncryptAll ──

  describe('reEncryptAll()', () => {
    test('rotates keys and re-encrypts all records', () => {
      store.loadJobs(sampleJobs);
      const result = store.reEncryptAll();
      expect(result.reEncrypted).toBe(3);
      expect(result.epoch).toBeGreaterThan(0);
    });

    test('data is still accessible after re-encryption', () => {
      store.loadJobs(sampleJobs);
      store.reEncryptAll();
      const jobs = store.getAllJobs();
      expect(jobs.length).toBe(3);
      expect(jobs.map(j => j.title)).toEqual(
        expect.arrayContaining([
          'Senior Node.js Developer',
          'React Frontend Engineer',
          'DevOps Freelancer',
        ])
      );
    });

    test('multiple rotations preserve data integrity', () => {
      store.loadJobs(sampleJobs);
      store.reEncryptAll();
      store.reEncryptAll();
      store.reEncryptAll();
      const jobs = store.getAllJobs();
      expect(jobs.length).toBe(3);
      // Verify full data fidelity
      const node = jobs.find(j => j.title === 'Senior Node.js Developer');
      expect(node.company).toBe('Acme Corp');
      expect(node.tags).toEqual(['node', 'api', 'microservices']);
    });

    test('changes the launch epoch', () => {
      const before = store.getStats().launchEpoch;
      store.reEncryptAll();
      const after = store.getStats().launchEpoch;
      expect(after).toBeGreaterThanOrEqual(before);
    });

    test('re-encrypts empty vault without error', () => {
      const result = store.reEncryptAll();
      expect(result.reEncrypted).toBe(0);
    });
  });

  // ── getStats ──

  describe('getStats()', () => {
    test('returns correct structure', () => {
      const stats = store.getStats();
      expect(stats).toHaveProperty('jobsInVault');
      expect(stats).toHaveProperty('totalLoaded');
      expect(stats).toHaveProperty('lastLoadedAt');
      expect(stats).toHaveProperty('launchEpoch');
    });

    test('tracks cumulative load count', () => {
      store.loadJobs([{ title: 'A' }]);
      store.loadJobs([{ title: 'B' }, { title: 'C' }]);
      const stats = store.getStats();
      expect(stats.totalLoaded).toBe(3);
    });

    test('tracks vault size accurately after deletes', () => {
      store.loadJobs([{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }]);
      store.deleteJob('a');
      expect(store.getStats().jobsInVault).toBe(1);
    });
  });
});
