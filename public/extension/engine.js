/**
 * Journey engine — stage persistence, legal transitions, resume, backoff.
 * Mirrors src/shared/state-machine.ts (same stage names & terminal rules).
 * Loaded BEFORE content.js as a content script (shared isolated world).
 */
(function (root) {
  'use strict';

  const STAGES = [
    'IDLE', 'LOGIN_REQUIRED', 'CLOUDFLARE_WAIT', 'OTP_REQUIRED', 'WEBFILE_REQUIRED',
    'SCANNING', 'DATE_SELECTED', 'CONFIRMATION_REQUIRED', 'PAYMENT_HANDOFF',
    'BOOKED', 'FAILED_RETRYABLE', 'FAILED_FINAL', 'PAUSED', 'STOPPED',
  ];

  const TERMINAL = ['BOOKED', 'FAILED_FINAL', 'STOPPED'];

  const TRANSITIONS = {
    IDLE: ['LOGIN_REQUIRED', 'SCANNING', 'WEBFILE_REQUIRED', 'CLOUDFLARE_WAIT', 'OTP_REQUIRED', 'PAYMENT_HANDOFF', 'PAUSED', 'STOPPED'],
    LOGIN_REQUIRED: ['CLOUDFLARE_WAIT', 'SCANNING', 'OTP_REQUIRED', 'PAYMENT_HANDOFF', 'FAILED_RETRYABLE', 'PAUSED', 'STOPPED', 'IDLE'],
    CLOUDFLARE_WAIT: ['SCANNING', 'LOGIN_REQUIRED', 'PAYMENT_HANDOFF', 'FAILED_RETRYABLE', 'PAUSED', 'STOPPED'],
    OTP_REQUIRED: ['PAYMENT_HANDOFF', 'SCANNING', 'FAILED_RETRYABLE', 'STOPPED'],
    WEBFILE_REQUIRED: ['SCANNING', 'CONFIRMATION_REQUIRED', 'PAYMENT_HANDOFF', 'FAILED_RETRYABLE', 'STOPPED'],
    SCANNING: ['DATE_SELECTED', 'CLOUDFLARE_WAIT', 'LOGIN_REQUIRED', 'WEBFILE_REQUIRED', 'OTP_REQUIRED', 'PAYMENT_HANDOFF', 'BOOKED', 'FAILED_RETRYABLE', 'PAUSED', 'STOPPED'],
    DATE_SELECTED: ['CONFIRMATION_REQUIRED', 'SCANNING', 'PAYMENT_HANDOFF', 'BOOKED', 'FAILED_RETRYABLE', 'STOPPED'],
    CONFIRMATION_REQUIRED: ['PAYMENT_HANDOFF', 'SCANNING', 'DATE_SELECTED', 'BOOKED', 'FAILED_RETRYABLE', 'STOPPED'],
    PAYMENT_HANDOFF: ['OTP_REQUIRED', 'BOOKED', 'FAILED_RETRYABLE', 'STOPPED'],
    BOOKED: ['IDLE'],
    FAILED_RETRYABLE: ['SCANNING', 'LOGIN_REQUIRED', 'CLOUDFLARE_WAIT', 'PAYMENT_HANDOFF', 'IDLE', 'FAILED_FINAL', 'STOPPED'],
    FAILED_FINAL: ['IDLE'],
    PAUSED: ['SCANNING', 'LOGIN_REQUIRED', 'IDLE', 'STOPPED'],
    STOPPED: ['IDLE'],
  };

  const NEXT_ACTION = {
    IDLE: 'Press Start',
    LOGIN_REQUIRED: 'Fill credentials / sign in',
    CLOUDFLARE_WAIT: 'Solve Cloudflare manually',
    OTP_REQUIRED: 'Type OTP from your phone',
    WEBFILE_REQUIRED: 'Upload webfiles',
    SCANNING: 'Scanning available dates',
    DATE_SELECTED: 'Click Continue Booking',
    CONFIRMATION_REQUIRED: 'Confirm the prompt',
    PAYMENT_HANDOFF: 'Select method & pay',
    BOOKED: 'Slot booked — finish payment',
    FAILED_RETRYABLE: 'Retrying with backoff',
    FAILED_FINAL: 'Failed — review logs',
    PAUSED: 'Paused — press Resume',
    STOPPED: 'Stopped',
  };

  const STORE_KEY = 'journey_v1';

  function defaultState(profileId) {
    return {
      stage: 'IDLE',
      profileId: profileId || 'default',
      attempt: 0,
      cycle: 0,
      datesFound: 0,
      nextRetryAt: null,
      lastError: null,
      idempotencyKey: null,
      updatedAt: Date.now(),
    };
  }

  function canTransition(from, to) {
    if (from === to) return true;
    return (TRANSITIONS[from] || []).includes(to);
  }

  async function load(profileId) {
    const s = await chrome.storage.local.get([STORE_KEY, 'journeyActive', 'activeProfile']);
    let state = s[STORE_KEY];
    // migration: old boolean journeyActive → resumable SCANNING snapshot
    if (!state && s.journeyActive) {
      state = { ...defaultState('default'), stage: 'SCANNING', updatedAt: Date.now() };
      await chrome.storage.local.set({ [STORE_KEY]: state });
    }
    const pid = profileId || ('p' + (s.activeProfile || 1));
    if (state && state.profileId !== pid) return { ...defaultState(pid) };
    return state || defaultState(pid);
  }

  async function save(state) {
    state.updatedAt = Date.now();
    await chrome.storage.local.set({ [STORE_KEY]: state });
    return state;
  }

  async function setStage(stage, patch) {
    if (!STAGES.includes(stage)) return null;
    const prev = await load();
    if (!canTransition(prev.stage, stage)) {
      // Illegal transition: record but do not corrupt state.
      console.warn('[IVACEngine] illegal transition', prev.stage, '->', stage);
      return null;
    }
    const next = Object.assign({}, prev, patch || {}, { stage, updatedAt: Date.now() });
    if (stage === 'BOOKED' && !next.idempotencyKey) {
      next.idempotencyKey = 'booked:' + next.profileId + ':' + Date.now();
    }
    if (stage === 'STOPPED' || stage === 'IDLE' || stage === 'FAILED_FINAL') next.nextRetryAt = null;
    return save(next);
  }

  async function patch(fields) {
    const prev = await load();
    return save(Object.assign({}, prev, fields || {}));
  }

  function isTerminal(stage) { return TERMINAL.includes(stage); }

  async function canResume() {
    const s = await load();
    return s.stage !== 'IDLE' && !isTerminal(s.stage);
  }

  /** Duplicate-booking guard: only IDLE / FAILED-final / STOPPED can start a new run. */
  async function canStartRun() {
    const s = await load();
    return s.stage !== 'BOOKED';
  }

  function backoffMs(attempt, base, factor, max) {
    const b = base || 1000, f = factor || 2, m = max || 60000;
    const exp = Math.min(m, b * Math.pow(f, Math.max(0, attempt - 1)));
    return Math.round(exp / 2 + Math.random() * (exp / 2));
  }

  async function markRetryable(errorMsg) {
    const s = await load();
    const attempt = (s.attempt || 0) + 1;
    return setStage('FAILED_RETRYABLE', {
      attempt,
      lastError: String(errorMsg || '').slice(0, 300),
      nextRetryAt: Date.now() + backoffMs(attempt),
    });
  }

  async function reset() {
    const s = await load();
    return save({ ...defaultState(s.profileId) });
  }

  function nextAction(stage) { return NEXT_ACTION[stage] || ''; }

  root.IVACEngine = {
    STAGES, TERMINAL, TRANSITIONS, NEXT_ACTION,
    load, save, setStage, patch, canTransition, isTerminal,
    canResume, canStartRun, backoffMs, markRetryable, reset, nextAction,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
