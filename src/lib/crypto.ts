/**
 * Server-side secret encryption (AES-256-GCM).
 * Stored format: enc:v1:<iv-b64>:<ciphertext-b64>
 * Legacy plaintext values are detected and transparently readable,
 * then re-encrypted on next write (lazy migration).
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'crypto';

const PREFIX = 'enc:v1:';

function deriveKey(): Buffer {
  const raw = process.env.ENCRYPTION_KEY;
  if (raw) {
    const buf = Buffer.from(raw, 'base64');
    if (buf.length === 32) return buf;
    return createHash('sha256').update(raw).digest(); // stretch arbitrary secret
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('ENCRYPTION_KEY is required in production');
  }
  // Dev-only fallback derived from dashboard token (never used in prod).
  return createHash('sha256').update(`dev:${process.env.DASHBOARD_TOKEN ?? 'local'}`).digest();
}

export function isEncrypted(value: string): boolean {
  return typeof value === 'string' && value.startsWith(PREFIX);
}

export function encryptSecret(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', deriveKey(), iv);
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}:${Buffer.concat([ct, tag]).toString('base64')}`;
}

export function decryptSecret(stored: string): string {
  if (!stored) return '';
  if (!isEncrypted(stored)) return stored; // legacy plaintext (pre-migration)
  try {
    // format: enc:v1:<iv>:<payload>
    const parts = stored.split(':');
    const ivB64 = parts[2];
    const payloadB64 = parts[3];
    if (!ivB64 || !payloadB64) throw new Error('malformed');
    const iv = Buffer.from(ivB64, 'base64');
    const payload = Buffer.from(payloadB64, 'base64');
    const tag = payload.subarray(payload.length - 16);
    const ct = payload.subarray(0, payload.length - 16);
    const decipher = createDecipheriv('aes-256-gcm', deriveKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
  } catch {
    throw new Error('secret_decryption_failed');
  }
}

/** Constant-time string compare for tokens. */
export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}
