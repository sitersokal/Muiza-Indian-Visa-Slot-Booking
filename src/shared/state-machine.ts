/**
 * Journey state machine — shared contract between extension engine,
 * server Playwright runner, and dashboard.
 *
 * Single source of truth for booking journey stages and legal transitions.
 * Pure module: no I/O, fully unit-testable.
 */

export const STAGES = [
  'IDLE',
  'LOGIN_REQUIRED',
  'CLOUDFLARE_WAIT',
  'OTP_REQUIRED',
  'WEBFILE_REQUIRED',
  'SCANNING',
  'DATE_SELECTED',
  'CONFIRMATION_REQUIRED',
  'PAYMENT_HANDOFF',
  'BOOKED',
  'FAILED_RETRYABLE',
  'FAILED_FINAL',
  'PAUSED',
  'STOPPED',
] as const;

export type JourneyStage = (typeof STAGES)[number];

export const TERMINAL_STAGES: readonly JourneyStage[] = ['BOOKED', 'FAILED_FINAL', 'STOPPED'];

const TRANSITIONS: Record<JourneyStage, readonly JourneyStage[]> = {
  IDLE: ['LOGIN_REQUIRED', 'SCANNING', 'WEBFILE_REQUIRED', 'CLOUDFLARE_WAIT', 'OTP_REQUIRED', 'PAYMENT_HANDOFF', 'PAUSED', 'STOPPED'],
  LOGIN_REQUIRED: ['CLOUDFLARE_WAIT', 'SCANNING', 'OTP_REQUIRED', 'PAYMENT_HANDOFF', 'FAILED_RETRYABLE', 'PAUSED', 'STOPPED', 'IDLE'],
  CLOUDFLARE_WAIT: ['SCANNING', 'LOGIN_REQUIRED', 'PAYMENT_HANDOFF', 'FAILED_RETRYABLE', 'PAUSED', 'STOPPED'],
  OTP_REQUIRED: ['PAYMENT_HANDOFF', 'SCANNING', 'FAILED_RETRYABLE', 'STOPPED'],
  WEBFILE_REQUIRED: ['SCANNING', 'CONFIRMATION_REQUIRED', 'PAYMENT_HANDOFF', 'FAILED_RETRYABLE', 'STOPPED'],
  SCANNING: ['DATE_SELECTED', 'CLOUDFLARE_WAIT', 'LOGIN_REQUIRED', 'WEBFILE_REQUIRED', 'OTP_REQUIRED', 'PAYMENT_HANDOFF', 'BOOKED', 'FAILED_RETRYABLE', 'PAUSED', 'STOPPED'],
  DATE_SELECTED: ['CONFIRMATION_REQUIRED', 'SCANNING', 'PAYMENT_HANDOFF', 'BOOKED', 'FAILED_RETRYABLE', 'STOPPED'],
  CONFIRMATION_REQUIRED: ['PAYMENT_HANDOFF', 'SCANNING', 'DATE_SELECTED', 'BOOKED', 'FAILED_RETRYABLE', 'STOPPED'],
  PAYMENT_HANDOFF: ['OTP_REQUIRED', 'BOOKED', 'FAILED_RETRYABLE', 'STOPPED'],
  BOOKED: ['IDLE'], // reset only — prevents duplicate booking runs
  FAILED_RETRYABLE: ['SCANNING', 'LOGIN_REQUIRED', 'CLOUDFLARE_WAIT', 'PAYMENT_HANDOFF', 'IDLE', 'FAILED_FINAL', 'STOPPED'],
  FAILED_FINAL: ['IDLE'],
  PAUSED: ['SCANNING', 'LOGIN_REQUIRED', 'IDLE', 'STOPPED'],
  STOPPED: ['IDLE'],
};

export interface JourneySnapshot {
  stage: JourneyStage;
  profileId: string;
  attempt: number;
  cycle: number;
  datesFound: number;
  nextRetryAt: number | null;
  lastError: string | null;
  idempotencyKey: string | null;
  updatedAt: number;
}

export function createSnapshot(profileId = 'default'): JourneySnapshot {
  return {
    stage: 'IDLE',
    profileId,
    attempt: 0,
    cycle: 0,
    datesFound: 0,
    nextRetryAt: null,
    lastError: null,
    idempotencyKey: null,
    updatedAt: Date.now(),
  };
}

export function isTerminal(stage: JourneyStage): boolean {
  return TERMINAL_STAGES.includes(stage);
}

export function isResumable(stage: JourneyStage): boolean {
  return stage !== 'IDLE' && !isTerminal(stage);
}

export function canTransition(from: JourneyStage, to: JourneyStage): boolean {
  if (from === to) return true; // stage update (counters etc.) is always allowed
  return (TRANSITIONS[from] ?? []).includes(to);
}

export type TransitionResult =
  | { ok: true; snapshot: JourneySnapshot }
  | { ok: false; reason: string };

export function tryTransition(
  prev: JourneySnapshot,
  to: JourneyStage,
  patch: Partial<Omit<JourneySnapshot, 'stage' | 'updatedAt'>> = {},
): TransitionResult {
  if (!STAGES.includes(to)) {
    return { ok: false, reason: `unknown_stage:${to}` };
  }
  if (!canTransition(prev.stage, to)) {
    return { ok: false, reason: `illegal_transition:${prev.stage}->${to}` };
  }
  const snapshot: JourneySnapshot = {
    ...prev,
    ...patch,
    stage: to,
    updatedAt: Date.now(),
  };
  if (to === 'BOOKED' && !snapshot.idempotencyKey) {
    // idempotency: one booking key per successful run
    snapshot.idempotencyKey = `booked:${snapshot.profileId}:${Date.now()}`;
  }
  if (to === 'STOPPED' || to === 'IDLE' || to === 'FAILED_FINAL') {
    snapshot.nextRetryAt = null;
  }
  return { ok: true, snapshot };
}

/** Human-readable next action shown on the status rail. */
export function nextAction(stage: JourneyStage): string {
  switch (stage) {
    case 'IDLE': return 'Press Start';
    case 'LOGIN_REQUIRED': return 'Fill credentials / sign in';
    case 'CLOUDFLARE_WAIT': return 'Solve Cloudflare manually';
    case 'OTP_REQUIRED': return 'Type OTP from your phone';
    case 'WEBFILE_REQUIRED': return 'Upload webfiles';
    case 'SCANNING': return 'Scanning available dates';
    case 'DATE_SELECTED': return 'Click Continue Booking';
    case 'CONFIRMATION_REQUIRED': return 'Confirm the prompt';
    case 'PAYMENT_HANDOFF': return 'Select method & pay';
    case 'BOOKED': return 'Slot booked — complete payment';
    case 'FAILED_RETRYABLE': return 'Retrying with backoff';
    case 'FAILED_FINAL': return 'Failed — review logs';
    case 'PAUSED': return 'Paused — press Resume';
    case 'STOPPED': return 'Stopped';
    default: return '';
  }
}
