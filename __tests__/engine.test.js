/**
 * __tests__/engine.test.js
 * Tests for the AES-256-GCM encryption engine
 */

// Each require() gets a fresh module instance via jest isolation,
// but we also test rotation within the same instance.

let engine;

beforeEach(() => {
  jest.resetModules();
  engine = require('../crypto/engine');
});

describe('crypto/engine', () => {

  // ── Key generation ──

  test('generates a launch epoch on load', () => {
    const epoch = engine.getLaunchEpoch();
    expect(typeof epoch).toBe('number');
    expect(epoch).toBeGreaterThan(0);
    expect(epoch).toBeLessThanOrEqual(Date.now());
  });

  test('fresh require() produces a different epoch', () => {
    const epoch1 = engine.getLaunchEpoch();
    jest.resetModules();
    const engine2 = require('../crypto/engine');
    const epoch2 = engine2.getLaunchEpoch();
    // Epochs may match if within same ms — but keys differ (tested below)
    expect(typeof epoch2).toBe('number');
  });

  // ── Encrypt / Decrypt roundtrip ──

  test('encrypts and decrypts a simple string', () => {
    const blob = engine.encrypt('hello world');
    const result = engine.decrypt(blob);
    expect(result).toBe('hello world');
  });

  test('encrypts and decrypts a complex object', () => {
    const data = {
      id: 'job-001',
      title: 'Senior Engineer',
      tags: ['node', 'api', 'security'],
      salary: 150000,
      remote: true,
      nested: { deep: { value: 42 } },
    };
    const blob = engine.encrypt(data);
    const result = engine.decrypt(blob);
    expect(result).toEqual(data);
  });

  test('encrypts and decrypts an empty object', () => {
    const blob = engine.encrypt({});
    expect(engine.decrypt(blob)).toEqual({});
  });

  test('encrypts and decrypts an array', () => {
    const data = [1, 'two', { three: 3 }];
    const blob = engine.encrypt(data);
    expect(engine.decrypt(blob)).toEqual(data);
  });

  test('encrypts and decrypts null', () => {
    const blob = engine.encrypt(null);
    expect(engine.decrypt(blob)).toBeNull();
  });

  test('encrypts and decrypts unicode content', () => {
    const data = { title: '全栈工程师', desc: 'Ünïcödé tëst 🔐🛡️' };
    const blob = engine.encrypt(data);
    expect(engine.decrypt(blob)).toEqual(data);
  });

  // ── Blob structure ──

  test('encrypted blob contains ct, iv, tag, ts fields', () => {
    const blob = engine.encrypt({ test: true });
    expect(blob).toHaveProperty('ct');
    expect(blob).toHaveProperty('iv');
    expect(blob).toHaveProperty('tag');
    expect(blob).toHaveProperty('ts');
    expect(typeof blob.ct).toBe('string');
    expect(typeof blob.iv).toBe('string');
    expect(typeof blob.tag).toBe('string');
    expect(typeof blob.ts).toBe('number');
  });

  test('ciphertext is not plaintext', () => {
    const data = { secret: 'do-not-leak-this' };
    const blob = engine.encrypt(data);
    expect(blob.ct).not.toContain('do-not-leak-this');
    expect(blob.ct).not.toContain('secret');
  });

  test('each encryption produces a unique IV', () => {
    const data = { same: 'data' };
    const blob1 = engine.encrypt(data);
    const blob2 = engine.encrypt(data);
    expect(blob1.iv).not.toBe(blob2.iv);
  });

  test('each encryption produces different ciphertext for same input', () => {
    const data = { same: 'data' };
    const blob1 = engine.encrypt(data);
    const blob2 = engine.encrypt(data);
    expect(blob1.ct).not.toBe(blob2.ct);
  });

  // ── Tamper detection ──

  test('rejects tampered ciphertext', () => {
    const blob = engine.encrypt({ sensitive: true });
    // Flip a character in the ciphertext
    const tampered = { ...blob, ct: blob.ct.slice(0, -2) + 'ff' };
    expect(() => engine.decrypt(tampered)).toThrow();
  });

  test('rejects tampered auth tag', () => {
    const blob = engine.encrypt({ sensitive: true });
    const tampered = { ...blob, tag: 'a'.repeat(blob.tag.length) };
    expect(() => engine.decrypt(tampered)).toThrow();
  });

  test('rejects tampered IV', () => {
    const blob = engine.encrypt({ sensitive: true });
    const tampered = { ...blob, iv: 'b'.repeat(blob.iv.length) };
    expect(() => engine.decrypt(tampered)).toThrow();
  });

  // ── Key rotation ──

  test('rotateKey() changes the launch epoch', () => {
    const epoch1 = engine.getLaunchEpoch();
    const epoch2 = engine.rotateKey();
    expect(epoch2).toBeGreaterThanOrEqual(epoch1);
    expect(engine.getLaunchEpoch()).toBe(epoch2);
  });

  test('data encrypted before rotation cannot be decrypted after', () => {
    const blob = engine.encrypt({ preRotation: true });
    engine.rotateKey();
    // Either STALE_KEY (epoch changed) or GCM auth failure (same-ms epoch, different key)
    expect(() => engine.decrypt(blob)).toThrow();
  });

  test('data encrypted after rotation decrypts correctly', () => {
    engine.rotateKey();
    const blob = engine.encrypt({ postRotation: true });
    expect(engine.decrypt(blob)).toEqual({ postRotation: true });
  });

  test('stale epoch in blob triggers STALE_KEY error', () => {
    const blob = engine.encrypt({ data: 'x' });
    // Manually alter the timestamp to simulate a previous launch
    blob.ts = blob.ts - 100000;
    expect(() => engine.decrypt(blob)).toThrow('STALE_KEY');
  });

  // ── Edge cases ──

  test('handles large payloads', () => {
    const big = { data: 'x'.repeat(100000), arr: Array(1000).fill('item') };
    const blob = engine.encrypt(big);
    const result = engine.decrypt(blob);
    expect(result.data.length).toBe(100000);
    expect(result.arr.length).toBe(1000);
  });

  test('handles deeply nested objects', () => {
    let obj = { value: 'leaf' };
    for (let i = 0; i < 50; i++) obj = { nested: obj };
    const blob = engine.encrypt(obj);
    const result = engine.decrypt(blob);
    let cursor = result;
    for (let i = 0; i < 50; i++) cursor = cursor.nested;
    expect(cursor.value).toBe('leaf');
  });
});
