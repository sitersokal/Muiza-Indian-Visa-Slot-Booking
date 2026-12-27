import { describe, it, expect } from 'vitest';
import {
  STAGES,
  createSnapshot,
  canTransition,
  tryTransition,
  isTerminal,
  isResumable,
  nextAction,
} from '../state-machine';

describe('journey state machine', () => {
  it('starts in IDLE and is not resumable', () => {
    const s = createSnapshot('p1');
    expect(s.stage).toBe('IDLE');
    expect(isResumable(s.stage)).toBe(false);
    expect(isTerminal(s.stage)).toBe(false);
  });

  it('allows the happy-path transitions', () => {
    const path = [
      'IDLE', 'LOGIN_REQUIRED', 'CLOUDFLARE_WAIT', 'SCANNING',
      'DATE_SELECTED', 'CONFIRMATION_REQUIRED', 'PAYMENT_HANDOFF', 'BOOKED',
    ] as const;
    for (let i = 0; i < path.length - 1; i++) {
      expect(canTransition(path[i], path[i + 1]), `${path[i]} -> ${path[i + 1]}`).toBe(true);
    }
  });

  it('rejects illegal transitions with a reason', () => {
    const s = createSnapshot();
    const res = tryTransition(s, 'BOOKED'); // IDLE -> BOOKED is illegal
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toContain('illegal_transition');
  });

  it('assigns an idempotency key exactly once on BOOKED', () => {
    let s = createSnapshot('p2');
    const r1 = tryTransition(
      { ...s, stage: 'PAYMENT_HANDOFF' },
      'BOOKED',
    );
    expect(r1.ok).toBe(true);
    if (r1.ok) {
      s = r1.snapshot;
      expect(s.idempotencyKey).toMatch(/^booked:p2:/);
      const again = tryTransition(s, 'BOOKED'); // same-stage update allowed
      expect(again.ok).toBe(true);
      if (again.ok) expect(again.snapshot.idempotencyKey).toBe(s.idempotencyKey);
    }
  });

  it('BOOKED only transitions to IDLE (reset) — prevents duplicate runs', () => {
    expect(canTransition('BOOKED', 'IDLE')).toBe(true);
    expect(canTransition('BOOKED', 'SCANNING')).toBe(false);
    expect(isTerminal('BOOKED')).toBe(true);
  });

  it('clears nextRetryAt on terminal stages', () => {
    const s = { ...createSnapshot(), stage: 'FAILED_RETRYABLE' as const, nextRetryAt: Date.now() + 5000 };
    const r = tryTransition(s, 'STOPPED');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.snapshot.nextRetryAt).toBeNull();
  });

  it('rejects unknown stages', () => {
    const r = tryTransition(createSnapshot(), 'FLYING' as never);
    expect(r.ok).toBe(false);
  });

  it('every stage has a next-action hint and appears in STAGES', () => {
    for (const stage of STAGES) {
      expect(nextAction(stage)).not.toBe('');
      expect(canTransition(stage, stage)).toBe(true); // self-update always legal
    }
  });

  it('resume set matches non-terminal, non-IDLE stages', () => {
    const resumable = STAGES.filter((s) => isResumable(s));
    expect(resumable).toContain('SCANNING');
    expect(resumable).toContain('OTP_REQUIRED');
    expect(resumable).not.toContain('IDLE');
    expect(resumable).not.toContain('BOOKED');
    expect(resumable).not.toContain('STOPPED');
  });
});
