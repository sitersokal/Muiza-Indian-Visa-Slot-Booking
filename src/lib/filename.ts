/**
 * Filename/path safety helpers — prevent path traversal and unsafe uploads.
 * Pure module (node path used only in safeJoin).
 */
import * as path from 'path';

const UNSAFE_GLOBAL = /[^\w.\-]+/g;

/**
 * Sanitize an arbitrary client filename into a safe basename:
 * - strips directories and traversal segments
 * - removes control characters and unsafe characters
 * - prevents hidden files (leading dots) and reserved Windows names
 * - enforces max length while preserving extension
 */
export function sanitizeFilename(name: string, opts: { max?: number } = {}): string {
  const max = opts.max ?? 100;
  let base = String(name ?? '').split(/[\\/]/).pop() ?? '';
  base = base.replace(/[\u0000-\u001f\u007f]/g, '');
  base = base.replace(UNSAFE_GLOBAL, '_');
  base = base.replace(/^\.+/, '');
  base = base.replace(/_{2,}/g, '_');
  if (!base) base = 'file';

  const reserved = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;
  if (reserved.test(base)) base = `file_${base}`;

  if (base.length > max) {
    const ext = path.extname(base).slice(0, 16);
    base = base.slice(0, Math.max(1, max - ext.length)) + ext;
  }
  return base;
}

/**
 * Join baseDir with a (already sanitized) name and guarantee the result
 * stays inside baseDir. Throws on traversal attempts.
 */
export function safeJoin(baseDir: string, name: string): string {
  const base = path.resolve(baseDir);
  const target = path.resolve(base, sanitizeFilename(name));
  if (target !== base && !target.startsWith(base + path.sep)) {
    throw new Error('path_traversal_blocked');
  }
  return target;
}
