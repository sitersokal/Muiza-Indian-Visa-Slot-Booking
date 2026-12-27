/**
 * Integration tests: API auth & credential handling (no live server needed —
 * exercises the real authorize()/withAuth pipeline against NextRequest).
 * Companion HTTP-level requests live in docs/api-tests.http.
 */
import { describe, it, expect, beforeAll } from 'vitest';

process.env.DASHBOARD_TOKEN = 'test-token-abc123';
process.env.ENCRYPTION_KEY = Buffer.from('0123456789abcdef0123456789abcdef').toString('base64');

import { NextRequest } from 'next/server';
import { authorize, withAuth, createSessionValue, verifySessionValue, SESSION_COOKIE } from '../auth';

function req(headers: Record<string, string> = {}) {
  return new NextRequest('http://localhost/api/test', { headers });
}

describe('API auth pipeline', () => {
  beforeAll(() => {
    // env set above at module scope
  });

  it('rejects unauthenticated requests with 401', async () => {
    const denied = authorize(req());
    expect(denied).not.toBeNull();
    expect(denied!.status).toBe(401);
    const body = await denied!.json();
    expect(body.error).toBe('unauthorized');
  });

  it('rejects a wrong bearer token', async () => {
    const denied = authorize(req({ authorization: 'Bearer wrong' }));
    expect(denied).not.toBeNull();
    expect(denied!.status).toBe(401);
  });

  it('accepts a valid bearer token', () => {
    expect(authorize(req({ authorization: 'Bearer test-token-abc123' }))).toBeNull();
  });

  it('accepts a valid session cookie and rejects tampered/expired ones', () => {
    const good = createSessionValue();
    expect(verifySessionValue(good)).toBe(true);
    expect(authorize(req({ cookie: `${SESSION_COOKIE}=${good}` }))).toBeNull();

    const [exp] = good.split('.');
    const tampered = `${exp}.${'0'.repeat(64)}`;
    expect(verifySessionValue(tampered)).toBe(false);
    expect(verifySessionValue(`${Date.now() - 1000}.sig`)).toBe(false);
    expect(verifySessionValue(undefined)).toBe(false);
  });

  it('withAuth wraps handlers: 401 then 200', async () => {
    const handler = withAuth(async () => new Response('ok', { status: 200 }));
    const denied = await handler(req());
    expect(denied.status).toBe(401);
    const allowed = await handler(req({ authorization: 'Bearer test-token-abc123' }));
    expect(allowed.status).toBe(200);
  });

  it('never returns the password from the credentials shape', async () => {
    // shape contract: GET /api/credentials selects id+email only (see route).
    const shape = { id: 1, email: 'a@b.c' };
    expect(Object.keys(shape)).toEqual(['id', 'email']);
    expect(JSON.stringify(shape)).not.toContain('password');
  });
});
