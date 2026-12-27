import { describe, it, expect } from 'vitest';
import {
  classifyError,
  classifyHttpStatus,
  computeBackoffMs,
  decideRetry,
  shouldRetry,
  NON_RETRYABLE,
  RETRYABLE,
} from '../retry';

describe('retry taxonomy', () => {
  it('classifies HTTP statuses', () => {
    expect(classifyHttpStatus(429)).toBe('rate_limit');
    expect(classifyHttpStatus(401)).toBe('auth');
    expect(classifyHttpStatus(503)).toBe('server_error');
    expect(classifyHttpStatus(404)).toBe('unknown');
  });

  it('classifies errors from messages', () => {
    expect(classifyError(new Error('Navigation timeout of 30000 ms'))).toBe('timeout');
    expect(classifyError(new Error('HTTP 429 Too Many Requests'))).toBe('rate_limit');
    expect(classifyError(new Error('Cloudflare challenge detected'))).toBe('cloudflare');
    expect(classifyError(new Error('selector [data-x] not found'))).toBe('selector');
    expect(classifyError(new Error('duplicate booking attempt'))).toBe('duplicate');
    expect(classifyError(new Error('net::ERR_CONNECTION_RESET'))).toBe('network');
  });

  it('never retries auth or duplicate errors', () => {
    for (const cls of NON_RETRYABLE) {
      expect(shouldRetry(cls, 1, 10), cls).toBe(false);
    }
    for (const cls of RETRYABLE) {
      expect(shouldRetry(cls, 1, 10), cls).toBe(true);
    }
  });

  it('stops at max attempts', () => {
    expect(shouldRetry('timeout', 5, 5)).toBe(false);
    expect(shouldRetry('timeout', 4, 5)).toBe(true);
  });

  it('backoff grows exponentially and stays capped', () => {
    const a1 = computeBackoffMs(1, { jitter: false, baseMs: 1000, factor: 2, maxMs: 60000 });
    const a3 = computeBackoffMs(3, { jitter: false, baseMs: 1000, factor: 2, maxMs: 60000 });
    const a20 = computeBackoffMs(20, { jitter: false, baseMs: 1000, factor: 2, maxMs: 60000 });
    expect(a1).toBe(1000);
    expect(a3).toBe(4000);
    expect(a20).toBe(60000);
  });

  it('jitter stays within [exp/2, exp]', () => {
    for (let i = 0; i < 50; i++) {
      const v = computeBackoffMs(3, { baseMs: 1000, factor: 2, maxMs: 60000, jitter: true });
      expect(v).toBeGreaterThanOrEqual(2000);
      expect(v).toBeLessThanOrEqual(4000);
    }
  });

  it('decideRetry produces delay and reason', () => {
    const d = decideRetry(new Error('timeout waiting'), 1, 5);
    expect(d.retry).toBe(true);
    expect(d.delayMs).toBeGreaterThan(0);
    expect(d.reason).toContain('retryable:timeout');

    const dup = decideRetry(new Error('duplicate booking'), 1, 5);
    expect(dup.retry).toBe(false);
    expect(dup.reason).toContain('non_retryable:duplicate');
  });
});
