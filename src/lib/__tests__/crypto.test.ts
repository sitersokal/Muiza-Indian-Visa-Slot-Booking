import { describe, it, expect, beforeAll } from 'vitest';

process.env.ENCRYPTION_KEY = Buffer.from('0123456789abcdef0123456789abcdef').toString('base64');

import { encryptSecret, decryptSecret, isEncrypted, safeEqual } from '../crypto';

describe('secret encryption', () => {
  beforeAll(() => {
    // key is read lazily per call; env set above is sufficient
  });

  it('round-trips a password', () => {
    const plain = 'S3cret-P@ss!';
    const stored = encryptSecret(plain);
    expect(isEncrypted(stored)).toBe(true);
    expect(stored).not.toContain(plain);
    expect(decryptSecret(stored)).toBe(plain);
  });

  it('produces distinct ciphertext each time (fresh IV)', () => {
    const a = encryptSecret('same');
    const b = encryptSecret('same');
    expect(a).not.toBe(b);
    expect(decryptSecret(a)).toBe(decryptSecret(b));
  });

  it('reads legacy plaintext transparently (lazy migration)', () => {
    expect(isEncrypted('legacy-plain')).toBe(false);
    expect(decryptSecret('legacy-plain')).toBe('legacy-plain');
  });

  it('fails loudly on tampered ciphertext', () => {
    const stored = encryptSecret('x');
    const tampered = stored.slice(0, -4) + 'AAAA';
    expect(() => decryptSecret(tampered)).toThrow();
  });

  it('never logs the plaintext in the stored form', () => {
    const plain = 'TopSecret123';
    expect(encryptSecret(plain)).not.toMatch(/TopSecret123/);
  });

  it('safeEqual compares constant-time style', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });
});
