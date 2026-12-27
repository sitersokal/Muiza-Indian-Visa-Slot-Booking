/**
 * Dashboard/API authentication.
 * - Token from env DASHBOARD_TOKEN (required in production).
 * - Session cookie (HMAC-signed, 24h) for the dashboard UI.
 * - Bearer token supported for API tests / automation.
 * No wildcard auth, no credential exposure.
 */
import { createHmac } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { safeEqual } from './crypto';

export const SESSION_COOKIE = 'ivac_session';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export function authConfigured(): boolean {
  return Boolean(process.env.DASHBOARD_TOKEN);
}

function hmac(value: string): string {
  return createHmac('sha256', process.env.DASHBOARD_TOKEN ?? 'dev')
    .update(value)
    .digest('hex');
}

export function createSessionValue(now = Date.now()): string {
  const exp = String(now + SESSION_TTL_MS);
  return `${exp}.${hmac(exp)}`;
}

export function verifySessionValue(value: string | undefined, now = Date.now()): boolean {
  if (!value) return false;
  const [expStr, sig] = value.split('.');
  if (!expStr || !sig) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < now) return false;
  return safeEqual(sig, hmac(expStr));
}

function extractToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization');
  if (auth?.startsWith('Bearer ')) return auth.slice(7).trim();
  return null;
}

/** Returns null when authorized, otherwise a ready error response. */
export function authorize(req: NextRequest): NextResponse | null {
  if (!authConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      return NextResponse.json(
        { error: 'auth_not_configured', message: 'Set DASHBOARD_TOKEN before production use' },
        { status: 503 },
      );
    }
    return null; // dev mode: open with explicit opt-in via env
  }

  const bearer = extractToken(req);
  if (bearer && safeEqual(bearer, process.env.DASHBOARD_TOKEN as string)) return null;

  const cookie = req.cookies.get(SESSION_COOKIE)?.value;
  if (verifySessionValue(cookie)) return null;

  return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
}

type Handler<Args extends unknown[]> = (req: NextRequest, ...args: Args) => Promise<Response>;

/** Wrap a route handler with auth. */
export function withAuth<Args extends unknown[]>(handler: Handler<Args>): Handler<Args> {
  return async (req: NextRequest, ...args: Args) => {
    const denied = authorize(req);
    if (denied) return denied;
    return handler(req, ...args);
  };
}
