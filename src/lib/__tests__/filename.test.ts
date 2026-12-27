import { describe, it, expect } from 'vitest';
import * as path from 'path';
import { sanitizeFilename, safeJoin } from '../filename';

describe('filename sanitizer', () => {
  it('keeps normal names', () => {
    expect(sanitizeFilename('passport.pdf')).toBe('passport.pdf');
    expect(sanitizeFilename('webfile_v2.pdf')).toBe('webfile_v2.pdf');
  });

  it('strips directory components and traversal', () => {
    expect(sanitizeFilename('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFilename('..\\..\\windows\\system32\\cmd.exe')).toBe('cmd.exe');
    expect(sanitizeFilename('/absolute/path/file.pdf')).toBe('file.pdf');
  });

  it('removes control and unsafe characters', () => {
    expect(sanitizeFilename('my file\u0000\u001f.pdf')).toBe('my_file.pdf');
    expect(sanitizeFilename('report:?.pdf')).toBe('report_.pdf'); // collapsed
  });

  it('prevents hidden files', () => {
    expect(sanitizeFilename('.env')).toBe('env');
    expect(sanitizeFilename('...secret')).toBe('secret');
  });

  it('handles empty/unsafe-only names', () => {
    expect(sanitizeFilename('')).toBe('file');
    expect(sanitizeFilename('///')).toBe('file');
  });

  it('escapes reserved windows names', () => {
    expect(sanitizeFilename('CON.pdf')).toBe('file_CON.pdf');
  });

  it('enforces max length while keeping extension', () => {
    const long = 'a'.repeat(300) + '.pdf';
    const out = sanitizeFilename(long, { max: 50 });
    expect(out.length).toBeLessThanOrEqual(50);
    expect(out.endsWith('.pdf')).toBe(true);
  });
});

describe('safeJoin', () => {
  const base = path.resolve('/tmp/uploads');

  it('joins sanitized names inside base', () => {
    const out = safeJoin(base, 'doc.pdf');
    expect(out.startsWith(base + path.sep)).toBe(true);
    expect(out.endsWith('doc.pdf')).toBe(true);
  });

  it('blocks traversal even with crafted names', () => {
    // sanitize reduces this to 'evil' inside base — never escapes
    const out = safeJoin(base, '../../evil');
    expect(out.startsWith(base + path.sep)).toBe(true);
  });
});
