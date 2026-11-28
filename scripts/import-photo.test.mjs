import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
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

  const makeSrc = async () => {
    const dir = mkdtempSync(join(tmpdir(), 'import-photo-'));
    const src = join(dir, 'src.jpg');
    await sharp({ create: { width: 400, height: 300, channels: 3, background: '#445566' } })
      .jpeg()
      .toFile(src);
    return { dir, src };
  };

  it.each(['../../evil', '..', 'Foo Bar'])('rejects slug %j and writes nothing', async (slug) => {
    const { dir, src } = await makeSrc();
    const out = join(dir, 'out');
    const result = run(src, slug, '--out-dir', out);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('slug');
    expect(existsSync(out) ? readdirSync(out) : []).toEqual([]);
    expect(existsSync(join(dir, '..', 'evil.jpg'))).toBe(false);
  });

  it('rejects a non-numeric --index', async () => {
    const { dir, src } = await makeSrc();
    const result = run(src, 'ok', '--index', 'x1', '--out-dir', dir);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('--index');
  });

  it('rejects a flag with a missing value or a value starting with --', async () => {
    const { dir, src } = await makeSrc();
    const missing = run(src, 'ok', '--index');
    expect(missing.status).toBe(2);
    expect(missing.stderr).toContain('--index');
    const dashed = run(src, 'ok', '--out-dir', '--force');
    expect(dashed.status).toBe(2);
    expect(dashed.stderr).toContain('--out-dir');
    expect(existsSync(join(dir, 'ok.jpg'))).toBe(false);
  });

  it('prints a plain error, no stack trace, for a non-image file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'import-photo-'));
    const txt = join(dir, 'notes.txt');
    writeFileSync(txt, 'not a photo');
    const result = run(txt, 'ok', '--out-dir', dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`Couldn't read ${txt} as a photo. Use a JPEG or PNG.`);
    expect(result.stderr).not.toContain('    at ');
  });

  it('refuses to overwrite without --force and replaces with it', async () => {
    const { dir, src } = await makeSrc();
    const out = join(dir, 'ok.jpg');
    expect(run(src, 'ok', '--out-dir', dir).status).toBe(0);
    const again = run(src, 'ok', '--out-dir', dir);
    expect(again.status).toBe(1);
    expect(again.stderr).toContain(`${out} already exists; pass --force to replace it`);
    const forced = run(src, 'ok', '--out-dir', dir, '--force');
    expect(forced.status).toBe(0);
    expect(forced.stdout).toContain(`Replaced ${out}`);
  });

  it('usage mentions JPEG or PNG and not HEIC', () => {
    const result = run();
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/JPEG or PNG/);
    expect(result.stderr).not.toMatch(/HEIC/i);
  });
});
