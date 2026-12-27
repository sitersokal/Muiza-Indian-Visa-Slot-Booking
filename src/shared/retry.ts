/**
 * Retry taxonomy + exponential backoff with jitter.
 * Pure module — used by server runner and mirrored by the extension engine.
 */

export type ErrorClass =
  | 'timeout'
  | 'rate_limit'
  | 'server_error'
  | 'network'
  | 'selector'
  | 'auth'
  | 'duplicate'
  | 'cloudflare'
  | 'unknown';

export interface BackoffOptions {
  baseMs?: number;
  factor?: number;
  maxMs?: number;
  jitter?: boolean;
}

export const RETRYABLE: readonly ErrorClass[] = [
  'timeout',
  'rate_limit',
  'server_error',
  'network',
  'selector',
  'cloudflare',
  'unknown',
];

/** Never retried automatically — needs user action or must not be repeated. */
export const NON_RETRYABLE: readonly ErrorClass[] = ['auth', 'duplicate'];

export function classifyHttpStatus(status: number): ErrorClass {
  if (status === 429) return 'rate_limit';
  if (status === 401 || status === 403) return 'auth';
  if (status >= 500) return 'server_error';
  if (status >= 400) return 'unknown';
  return 'unknown';
}

export function classifyError(err: unknown): ErrorClass {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const m = msg.toLowerCase();
  if (m.includes('timeout') || m.includes('timed out')) return 'timeout';
  if (m.includes('429') || m.includes('rate limit')) return 'rate_limit';
  if (m.includes('cloudflare') || m.includes('turnstile')) return 'cloudflare';
  if (m.includes('selector') || m.includes('element not found')) return 'selector';
  if (m.includes('duplicate') || m.includes('already booked')) return 'duplicate';
  if (m.includes('unauthorized') || m.includes('401')) return 'auth';
  if (m.includes('net::') || m.includes('fetch failed') || m.includes('econn')) return 'network';
  if (m.includes('5') && m.includes('server')) return 'server_error';
  return 'unknown';
}

export function shouldRetry(cls: ErrorClass, attempt: number, maxAttempts: number): boolean {
  if (attempt >= maxAttempts) return false;
  return (RETRYABLE as readonly string[]).includes(cls);
}

/** Exponential backoff with full jitter, capped at maxMs. */
export function computeBackoffMs(attempt: number, opts: BackoffOptions = {}): number {
  const base = opts.baseMs ?? 1000;
  const factor = opts.factor ?? 2;
  const max = opts.maxMs ?? 60_000;
  const jitter = opts.jitter ?? true;
  const exp = Math.min(max, base * Math.pow(factor, Math.max(0, attempt - 1)));
  if (!jitter) return Math.round(exp);
  return Math.round(exp / 2 + Math.random() * (exp / 2));
}

export function nextRetryAt(nowMs: number, attempt: number, opts?: BackoffOptions): number {
  return nowMs + computeBackoffMs(attempt, opts);
}

export interface RetryDecision {
  retry: boolean;
  delayMs: number;
  cls: ErrorClass;
  reason: string;
}

export function decideRetry(
  err: unknown,
  attempt: number,
  maxAttempts: number,
  opts?: BackoffOptions,
): RetryDecision {
  const cls = classifyError(err);
  const retry = shouldRetry(cls, attempt, maxAttempts);
  const delayMs = retry ? computeBackoffMs(attempt, opts) : 0;
  const reason = retry
    ? `retryable:${cls}`
    : attempt >= maxAttempts
      ? 'max_attempts_reached'
      : `non_retryable:${cls}`;
  return { retry, delayMs, cls, reason };
}
