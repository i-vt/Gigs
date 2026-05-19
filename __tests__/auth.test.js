/**
 * __tests__/auth.test.js
 * Tests for the admin authentication middleware
 */

let auth;

beforeEach(() => {
  jest.resetModules();
  auth = require('../middleware/auth');
});

// Helpers to create mock req/res/next
function mockReq(overrides = {}) {
  return {
    headers: {},
    cookies: {},
    query: {},
    body: {},
    ...overrides,
  };
}

function mockRes() {
  const res = {
    _status: 200,
    _json: null,
    _cookie: null,
    status(code) { res._status = code; return res; },
    json(data) { res._json = data; return res; },
    cookie(name, val, opts) { res._cookie = { name, val, opts }; return res; },
  };
  return res;
}

describe('middleware/auth', () => {

  // ── Token generation ──

  describe('getToken()', () => {
    test('returns a valid UUID v4 string', () => {
      const token = auth.getToken();
      expect(token).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
      );
    });

    test('returns the same token within same module load', () => {
      expect(auth.getToken()).toBe(auth.getToken());
    });

    test('different module loads produce different tokens', () => {
      const token1 = auth.getToken();
      jest.resetModules();
      const auth2 = require('../middleware/auth');
      const token2 = auth2.getToken();
      // Theoretically could collide, but UUID v4 collision is astronomically unlikely
      expect(token2).not.toBe(token1);
    });
  });

  // ── printToken ──

  describe('printToken()', () => {
    test('prints to console without throwing', () => {
      const spy = jest.spyOn(console, 'log').mockImplementation(() => {});
      expect(() => auth.printToken()).not.toThrow();
      expect(spy).toHaveBeenCalled();
      // Verify token appears in output
      const allOutput = spy.mock.calls.map(c => c.join(' ')).join(' ');
      expect(allOutput).toContain(auth.getToken());
      spy.mockRestore();
    });

    test('prints only once (idempotent)', () => {
      const spy = jest.spyOn(console, 'log').mockImplementation(() => {});
      auth.printToken();
      const count1 = spy.mock.calls.length;
      auth.printToken();
      const count2 = spy.mock.calls.length;
      expect(count2).toBe(count1); // no additional calls
      spy.mockRestore();
    });
  });

  // ── requireAdmin middleware ──

  describe('requireAdmin()', () => {
    test('allows request with valid X-Admin-Token header', () => {
      const token = auth.getToken();
      const req = mockReq({ headers: { 'x-admin-token': token } });
      const res = mockRes();
      const next = jest.fn();

      auth.requireAdmin(req, res, next);
      expect(next).toHaveBeenCalledTimes(1);
      expect(res._status).toBe(200); // not set to 401
    });

    test('allows request with valid cookie', () => {
      const token = auth.getToken();
      const req = mockReq({ cookies: { admin_token: token } });
      const res = mockRes();
      const next = jest.fn();

      auth.requireAdmin(req, res, next);
      expect(next).toHaveBeenCalledTimes(1);
    });

    test('allows request with valid query param', () => {
      const token = auth.getToken();
      const req = mockReq({ query: { token } });
      const res = mockRes();
      const next = jest.fn();

      auth.requireAdmin(req, res, next);
      expect(next).toHaveBeenCalledTimes(1);
    });

    test('rejects request with no token', () => {
      const req = mockReq();
      const res = mockRes();
      const next = jest.fn();

      auth.requireAdmin(req, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(res._status).toBe(401);
      expect(res._json.error).toBe('Unauthorized');
    });

    test('rejects request with wrong token', () => {
      const req = mockReq({ headers: { 'x-admin-token': 'wrong-token-value' } });
      const res = mockRes();
      const next = jest.fn();

      auth.requireAdmin(req, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(res._status).toBe(401);
    });

    test('rejects empty string token', () => {
      const req = mockReq({ headers: { 'x-admin-token': '' } });
      const res = mockRes();
      const next = jest.fn();

      auth.requireAdmin(req, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(res._status).toBe(401);
    });

    test('rejects undefined token gracefully', () => {
      const req = mockReq({ headers: { 'x-admin-token': undefined } });
      const res = mockRes();
      const next = jest.fn();

      auth.requireAdmin(req, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(res._status).toBe(401);
    });

    test('header takes precedence over cookie and query', () => {
      const token = auth.getToken();
      const req = mockReq({
        headers: { 'x-admin-token': token },
        cookies: { admin_token: 'bad' },
        query: { token: 'bad' },
      });
      const res = mockRes();
      const next = jest.fn();

      auth.requireAdmin(req, res, next);
      expect(next).toHaveBeenCalledTimes(1);
    });
  });

  // ── loginHandler ──

  describe('loginHandler()', () => {
    test('returns ok:true and sets cookie with valid token', () => {
      const token = auth.getToken();
      const req = mockReq({ body: { token } });
      const res = mockRes();

      auth.loginHandler(req, res);
      expect(res._json).toEqual({ ok: true });
      expect(res._cookie).not.toBeNull();
      expect(res._cookie.name).toBe('admin_token');
      expect(res._cookie.val).toBe(token);
      expect(res._cookie.opts.httpOnly).toBe(true);
      expect(res._cookie.opts.sameSite).toBe('strict');
    });

    test('rejects invalid token with 401', () => {
      const req = mockReq({ body: { token: 'invalid' } });
      const res = mockRes();

      auth.loginHandler(req, res);
      expect(res._status).toBe(401);
      expect(res._json.error).toBe('Invalid token');
    });

    test('rejects missing body gracefully', () => {
      const req = mockReq({ body: null });
      const res = mockRes();

      auth.loginHandler(req, res);
      expect(res._status).toBe(401);
    });

    test('rejects empty body', () => {
      const req = mockReq({ body: {} });
      const res = mockRes();

      auth.loginHandler(req, res);
      expect(res._status).toBe(401);
    });

    test('cookie has a max age of 4 hours', () => {
      const token = auth.getToken();
      const req = mockReq({ body: { token } });
      const res = mockRes();

      auth.loginHandler(req, res);
      expect(res._cookie.opts.maxAge).toBe(1000 * 60 * 60 * 4);
    });
  });
});
