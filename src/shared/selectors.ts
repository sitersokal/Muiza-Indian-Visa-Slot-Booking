/**
 * Selector registry — ordered candidates with confidence and failure reasons.
 * Replaces brittle one-off selector guesses. Pure module; consumed by the
 * server Playwright runner and mirrored (manually) by the extension engine.
 */

export interface SelectorCandidate {
  selector: string;
  /** 0..1 — higher wins when multiple match. */
  confidence: number;
  note?: string;
}

export interface SelectorFailure {
  stage: string;
  reason: string;
  tried: string[];
  at: number;
}

type Stage = 'login.email' | 'login.password' | 'login.submit' | 'webfile.input'
  | 'webfile.submit' | 'calendar.date' | 'booking.continue' | 'confirmation.ok'
  | 'payment.method' | 'payment.pay' | 'otp.input';

export const SELECTOR_REGISTRY: Record<Stage, SelectorCandidate[]> = {
  'login.email': [
    { selector: 'input[type="email"]', confidence: 0.9, note: 'standard email' },
    { selector: 'input[name="email"]', confidence: 0.85 },
    { selector: 'input[autocomplete="username"]', confidence: 0.8 },
    { selector: 'input[type="tel"]', confidence: 0.6, note: 'IVAC mobile login' },
    { selector: 'input[name*="mobile" i]', confidence: 0.6 },
    { selector: 'input[formcontrolname*="email" i]', confidence: 0.55, note: 'Angular' },
    { selector: 'input[placeholder*="mail" i]', confidence: 0.45 },
  ],
  'login.password': [
    { selector: 'input[type="password"]', confidence: 0.95 },
    { selector: 'input[autocomplete="current-password"]', confidence: 0.9 },
    { selector: 'input[name="password"]', confidence: 0.85 },
    { selector: 'input[formcontrolname*="password" i]', confidence: 0.55 },
  ],
  'login.submit': [
    { selector: 'button[type="submit"]', confidence: 0.9 },
    { selector: 'input[type="submit"]', confidence: 0.85 },
    { selector: 'button:has-text("Sign In")', confidence: 0.8, note: 'Playwright text engine' },
    { selector: 'button:has-text("Login")', confidence: 0.75 },
  ],
  'webfile.input': [
    { selector: 'input[type="file"]', confidence: 0.95 },
    { selector: 'input[accept*="pdf" i]', confidence: 0.7 },
    { selector: 'input[id*="file" i]', confidence: 0.5 },
  ],
  'webfile.submit': [
    { selector: 'button:has-text("Upload")', confidence: 0.8 },
    { selector: 'button[type="submit"]', confidence: 0.75 },
    { selector: 'button:has-text("Submit")', confidence: 0.7 },
  ],
  'calendar.date': [
    { selector: '[data-available="true"]', confidence: 0.95, note: 'explicit availability flag' },
    { selector: 'td:not(.disabled):not(.past) [role="button"]', confidence: 0.8 },
    { selector: '.calendar td:not(.disabled):not(.past)', confidence: 0.7 },
    { selector: '[role="gridcell"]:not([aria-disabled="true"])', confidence: 0.65 },
    { selector: '[class*="day"]:not(.disabled):not(.past)', confidence: 0.5 },
  ],
  'booking.continue': [
    { selector: 'button:has-text("Continue Booking")', confidence: 0.95 },
    { selector: 'button:has-text("Continue")', confidence: 0.7 },
    { selector: 'button:has-text("Next")', confidence: 0.6 },
  ],
  'confirmation.ok': [
    { selector: '[role="dialog"] button:has-text("Confirm")', confidence: 0.9 },
    { selector: '[role="dialog"] button:has-text("OK")', confidence: 0.85 },
    { selector: 'button:has-text("Yes")', confidence: 0.6 },
  ],
  'payment.method': [
    { selector: 'input[type="radio"][value*="bkash" i]', confidence: 0.9 },
    { selector: 'label:has-text("bKash")', confidence: 0.8 },
    { selector: 'label:has-text("Nagad")', confidence: 0.8 },
    { selector: '[class*="payment-method"]', confidence: 0.5 },
  ],
  'payment.pay': [
    { selector: 'button:has-text("Pay Now")', confidence: 0.95 },
    { selector: 'button:has-text("Make Payment")', confidence: 0.9 },
    { selector: 'button:has-text("Proceed")', confidence: 0.7 },
  ],
  'otp.input': [
    { selector: 'input[autocomplete="one-time-code"]', confidence: 0.95 },
    { selector: 'input[inputmode="numeric"][maxlength="6"]', confidence: 0.85 },
    { selector: 'input[name*="otp" i]', confidence: 0.8 },
    { selector: 'input[formcontrolname*="otp" i]', confidence: 0.6 },
  ],
};

export type StageName = keyof typeof SELECTOR_REGISTRY;

/** Candidates sorted by confidence descending (stable). */
export function ranked(stage: StageName): SelectorCandidate[] {
  return [...SELECTOR_REGISTRY[stage]].sort((a, b) => b.confidence - a.confidence);
}

/** Best selector for a stage (or null when registry empty). */
export function bestSelector(stage: StageName): SelectorCandidate | null {
  const list = ranked(stage);
  return list.length ? list[0] : null;
}

export function failureReport(stage: StageName, tried: string[], reason = 'no_match'): SelectorFailure {
  return { stage, reason, tried, at: Date.now() };
}

/** Minimum confidence to auto-act without user review. */
export const AUTO_ACTION_THRESHOLD = 0.6;
