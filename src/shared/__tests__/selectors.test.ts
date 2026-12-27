import { describe, it, expect } from 'vitest';
import { SELECTOR_REGISTRY, ranked, bestSelector, failureReport, AUTO_ACTION_THRESHOLD } from '../selectors';

describe('selector registry', () => {
  it('covers every booking stage', () => {
    const required = [
      'login.email', 'login.password', 'login.submit', 'webfile.input',
      'calendar.date', 'booking.continue', 'confirmation.ok',
      'payment.method', 'payment.pay', 'otp.input',
    ];
    for (const stage of required) {
      expect(SELECTOR_REGISTRY[stage as keyof typeof SELECTOR_REGISTRY], stage).toBeDefined();
      expect(SELECTOR_REGISTRY[stage as keyof typeof SELECTOR_REGISTRY].length).toBeGreaterThan(0);
    }
  });

  it('ranks candidates by confidence descending', () => {
    const list = ranked('login.email');
    for (let i = 1; i < list.length; i++) {
      expect(list[i - 1].confidence).toBeGreaterThanOrEqual(list[i].confidence);
    }
    expect(ranked('login.email')[0].selector).toBe('input[type="email"]');
  });

  it('bestSelector returns the top candidate', () => {
    const best = bestSelector('calendar.date');
    expect(best).not.toBeNull();
    expect(best!.confidence).toBeGreaterThanOrEqual(AUTO_ACTION_THRESHOLD);
  });

  it('failure reports include tried selectors and timestamp', () => {
    const f = failureReport('booking.continue', ['button.a', 'button.b']);
    expect(f.stage).toBe('booking.continue');
    expect(f.tried).toHaveLength(2);
    expect(f.reason).toBe('no_match');
    expect(f.at).toBeGreaterThan(0);
  });

  it('confidence values are within 0..1', () => {
    for (const list of Object.values(SELECTOR_REGISTRY)) {
      for (const c of list) {
        expect(c.confidence).toBeGreaterThanOrEqual(0);
        expect(c.confidence).toBeLessThanOrEqual(1);
        expect(c.selector.length).toBeGreaterThan(0);
      }
    }
  });
});
