import { describe, it, expect } from 'vitest';
import { wordsToDigits, normalizeOtpInput, formatOtpBoxes, isCompleteOtp, looksLikeWords } from '../otp';

describe('OTP parser', () => {
  it('converts english digit-words (keeps separators; normalize strips them)', () => {
    expect(wordsToDigits('one two three four five six')).toBe('1 2 3 4 5 6');
    expect(wordsToDigits('seven nine two')).toBe('7 9 2');
    expect(wordsToDigits('zero eight')).toBe('0 8');
    // full pipeline: words → digits
    expect(normalizeOtpInput('one two three four five six')).toBe('123456');
    expect(normalizeOtpInput('zero eight')).toBe('08');
  });

  it('ignores unknown words and keeps digits', () => {
    expect(normalizeOtpInput('code is 4829')).toBe('4829');
    expect(normalizeOtpInput('your otp: five six')).toBe('56');
    expect(wordsToDigits('4829')).toBe('4829');
  });

  it('normalizes mixed paste input', () => {
    expect(normalizeOtpInput('  OTP: 4 8 2 9 1 3 ')).toBe('482913');
    expect(normalizeOtpInput('four-eight-two-nine-one-three')).toBe('482913');
    expect(normalizeOtpInput('')).toBe('');
  });

  it('formats fixed-length boxes', () => {
    expect(formatOtpBoxes('482')).toEqual(['4', '8', '2', '', '', '']);
    expect(formatOtpBoxes('48291377')).toEqual(['4', '8', '2', '9', '1', '3']); // truncates
    expect(formatOtpBoxes('')).toEqual(['', '', '', '', '', '']);
  });

  it('validates completeness', () => {
    expect(isCompleteOtp('482913')).toBe(true);
    expect(isCompleteOtp('482')).toBe(false);
    expect(isCompleteOtp('four eight two nine one three')).toBe(true);
  });

  it('detects word-style input for the convert hint', () => {
    expect(looksLikeWords('five six nine')).toBe(true);
    expect(looksLikeWords('569')).toBe(false);
    expect(looksLikeWords('5 six')).toBe(false); // mixed with digits → not pure words
    expect(looksLikeWords('')).toBe(false);
  });
});
