import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

const script = new URL('./import-photo.mjs', import.meta.url).pathname;
const run = (...args) => spawnSync('node', [script, ...args], { encoding: 'utf8' });

describe('import-photo', () => {
  it('writes a 1600x2000 4:5 crop at the expected path', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'import-photo-'));
    const src = join(dir, 'src.jpg');
    await sharp({ create: { width: 4000, height: 3000, channels: 3, background: '#887766' } })
      .jpeg()
      .toFile(src);
    const result = run(src, 'test-soap', '--index', '2', '--out-dir', dir);
    expect(result.status).toBe(0);
    const out = join(dir, 'test-soap-2.jpg');
    expect(existsSync(out)).toBe(true);
    const meta = await sharp(out).metadata();
    expect([meta.width, meta.height, meta.format]).toEqual([1600, 2000, 'jpeg']);
  });

  it('exits non-zero with "not found" for a missing source', () => {
    const result = run('/nonexistent/nope.jpg', 'x');
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('not found');
  });
});
