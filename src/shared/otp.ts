/**
 * OTP parsing helpers — pure module.
 * Converts pasted text (digits, words, mixed) into a clean OTP code.
 * Used by the extension OTP console and unit tests.
 */

export const OTP_LENGTH = 6;

const WORD_DIGITS: Record<string, string> = {
  zero: '0', oh: '0', o: '0',
  one: '1', won: '1', uni: '1',
  two: '2', too: '2', to: '2', tee: '2',
  three: '3', free: '3', tree: '3',
  four: '4', for: '4', fore: '4',
  five: '5', fife: '5',
  six: '6', sicks: '6',
  seven: '7', sevn: '7',
  eight: '8', ate: '8', ait: '8',
  nine: '9', nyn: '9',
};

/** Map digit-words (english) to digits. Non-words pass through untouched. */
export function wordsToDigits(input: string): string {
  return input.replace(/[a-zA-Z]+/g, (word) => {
    const w = word.toLowerCase();
    return WORD_DIGITS[w] ?? '';
  });
}

/**
 * Normalize arbitrary pasted input into an OTP candidate:
 * - lowercases and converts known digit-words
 * - strips everything that is not 0-9
 */
export function normalizeOtpInput(raw: string): string {
  if (!raw) return '';
  const withDigits = wordsToDigits(raw);
  return withDigits.replace(/[^0-9]/g, '');
}

/** Split a code into per-box characters (pads/truncates to length). */
export function formatOtpBoxes(code: string, length: number = OTP_LENGTH): string[] {
  const clean = normalizeOtpInput(code).slice(0, length);
  const boxes: string[] = [];
  for (let i = 0; i < length; i++) boxes.push(clean[i] ?? '');
  return boxes;
}

export function isCompleteOtp(code: string, length: number = OTP_LENGTH): boolean {
  return normalizeOtpInput(code).length === length;
}

/** Suggest whether input looks like words (needs conversion) vs digits. */
export function looksLikeWords(raw: string): boolean {
  const t = (raw || '').trim();
  if (!t) return false;
  if (/[0-9]/.test(t)) return false;
  return /[a-zA-Z]{2,}/.test(t);
}
