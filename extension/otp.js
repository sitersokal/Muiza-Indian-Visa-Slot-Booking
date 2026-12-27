/**
 * OTP console helpers — pure module (no chrome APIs).
 * Loads in content script (global IVACOtp) and is unit-tested via CommonJS.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.IVACOtp = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const OTP_LENGTH = 6;

  const WORD_DIGITS = {
    zero: '0', oh: '0',
    one: '1', won: '1',
    two: '2', too: '2', to: '2',
    three: '3', free: '3', tree: '3',
    four: '4', for: '4', fore: '4',
    five: '5', fife: '5',
    six: '6',
    seven: '7', sevn: '7',
    eight: '8', ate: '8', ait: '8',
    nine: '9', nyn: '9',
  };

  function wordsToDigits(input) {
    return String(input || '').replace(/[a-zA-Z]+/g, (w) => WORD_DIGITS[w.toLowerCase()] ?? '');
  }

  function normalize(raw) {
    return wordsToDigits(raw).replace(/[^0-9]/g, '');
  }

  function formatBoxes(code, length) {
    const len = length || OTP_LENGTH;
    const clean = normalize(code).slice(0, len);
    const boxes = [];
    for (let i = 0; i < len; i++) boxes.push(clean[i] || '');
    return boxes;
  }

  function isComplete(code, length) {
    return normalize(code).length === (length || OTP_LENGTH);
  }

  function looksLikeWords(raw) {
    const t = String(raw || '').trim();
    if (!t || /[0-9]/.test(t)) return false;
    return /[a-zA-Z]{2,}/.test(t);
  }

  return { OTP_LENGTH, wordsToDigits, normalize, formatBoxes, isComplete, looksLikeWords };
});
