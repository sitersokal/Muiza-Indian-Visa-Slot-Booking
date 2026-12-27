import { describe, it, expect } from 'vitest';
// The extension ships a dependency-free OTP helper; unit-test the same file.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const extOtp = require('../../../extension/otp.js');

describe('extension OTP console helper (extension/otp.js)', () => {
  it('normalizes pasted words', () => {
    expect(extOtp.normalize('one two three four five six')).toBe('123456');
    expect(extOtp.normalize('OTP 9 8 7')).toBe('987');
  });

  it('formats boxes', () => {
    expect(extOtp.formatBoxes('12')).toEqual(['1', '2', '', '', '', '']);
  });

  it('validates completeness', () => {
    expect(extOtp.isComplete('123456')).toBe(true);
    expect(extOtp.isComplete('123')).toBe(false);
  });

  it('detects word input', () => {
    expect(extOtp.looksLikeWords('five six')).toBe(true);
    expect(extOtp.looksLikeWords('56')).toBe(false);
  });
});
