/**
 * __tests__/cookie-parser.test.js
 * Tests for the lightweight cookie parser middleware
 */

const cookieParser = require('../middleware/cookie-parser');

function mockReq(cookieHeader) {
  return {
    headers: cookieHeader !== undefined ? { cookie: cookieHeader } : {},
    cookies: undefined,
  };
}

describe('middleware/cookie-parser', () => {

  test('parses a single cookie', () => {
    const req = mockReq('admin_token=abc123');
    const next = jest.fn();
    cookieParser(req, {}, next);
    expect(req.cookies.admin_token).toBe('abc123');
    expect(next).toHaveBeenCalled();
  });

  test('parses multiple cookies', () => {
    const req = mockReq('a=1; b=2; c=3');
    const next = jest.fn();
    cookieParser(req, {}, next);
    expect(req.cookies).toEqual({ a: '1', b: '2', c: '3' });
  });

  test('handles missing cookie header', () => {
    const req = mockReq(undefined);
    const next = jest.fn();
    cookieParser(req, {}, next);
    expect(req.cookies).toEqual({});
    expect(next).toHaveBeenCalled();
  });

  test('handles empty cookie header', () => {
    const req = { headers: { cookie: '' }, cookies: undefined };
    const next = jest.fn();
    cookieParser(req, {}, next);
    expect(next).toHaveBeenCalled();
  });

  test('decodes URI-encoded values', () => {
    const req = mockReq('name=hello%20world');
    const next = jest.fn();
    cookieParser(req, {}, next);
    expect(req.cookies.name).toBe('hello world');
  });

  test('handles cookies with = in value', () => {
    const req = mockReq('data=base64==; other=val');
    const next = jest.fn();
    cookieParser(req, {}, next);
    expect(req.cookies.data).toBe('base64==');
    expect(req.cookies.other).toBe('val');
  });

  test('trims whitespace around keys and values', () => {
    const req = mockReq('  key  =  value  ;  foo  =  bar  ');
    const next = jest.fn();
    cookieParser(req, {}, next);
    expect(req.cookies.key).toBe('value');
    expect(req.cookies.foo).toBe('bar');
  });

  test('always calls next()', () => {
    const next = jest.fn();
    cookieParser(mockReq('a=1'), {}, next);
    expect(next).toHaveBeenCalledTimes(1);

    const next2 = jest.fn();
    cookieParser(mockReq(undefined), {}, next2);
    expect(next2).toHaveBeenCalledTimes(1);
  });
});
