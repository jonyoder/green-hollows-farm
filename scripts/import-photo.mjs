// Usage: node scripts/import-photo.mjs <source.jpg|png> <slug> [--index N] [--position P] [--out-dir DIR] [--force]
// Writes src/content/soaps/_photos/<slug>[-N].jpg: EXIF-rotated, cropped to 4:5,
// longest edge at most 2000px, JPEG quality 82.
// --position is a sharp position or gravity: attention (default), entropy, centre, north, ...
// To frame a small bar in a wide shot: --center X,Y (fractions of the source, the bar's middle)
// and --height H (fraction of the source height the crop covers, default 1).
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const USAGE =
  'usage: node scripts/import-photo.mjs <source.jpg|png> <slug> [--index N] [--position P] [--center X,Y --height H] [--out-dir DIR] [--force]\n' +
  'The source must be a JPEG or PNG.';
const fail = (message, code) => {
  console.error(message);
  process.exit(code);
};

const valueFlags = new Set(['index', 'position', 'center', 'height', 'out-dir']);
const boolFlags = new Set(['force']);
const args = process.argv.slice(2);
const flags = {};
const positional = [];
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) {
    positional.push(args[i]);
    continue;
  }
  const name = args[i].slice(2);
  if (boolFlags.has(name)) flags[name] = true;
  else if (valueFlags.has(name)) {
    const value = args[i + 1];
    if (value === undefined || value.startsWith('--')) fail(`--${name} needs a value.\n${USAGE}`, 2);
    flags[name] = value;
    i++;
  } else fail(`Unknown flag --${name}.\n${USAGE}`, 2);
}
const [source, slug] = positional;

if (!source || !slug) fail(USAGE, 2);
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
  fail(`Bad slug "${slug}": use lowercase letters, digits and single hyphens, like candy-cane.`, 2);
}
if (flags.index !== undefined && !/^\d+$/.test(flags.index)) {
  fail(`Bad --index "${flags.index}": use a whole number.`, 2);
}
if (!existsSync(source)) fail(`source not found: ${source}`, 1);

const outDir = flags['out-dir'] ?? join(root, 'src/content/soaps/_photos');
const out = join(outDir, `${slug}${flags.index !== undefined ? `-${flags.index}` : ''}.jpg`);
const replacing = existsSync(out);
if (replacing && !flags.force) fail(`${out} already exists; pass --force to replace it`, 1);

let rotated;
try {
  rotated = await sharp(source).rotate().toBuffer({ resolveWithObject: true });
} catch {
  fail(`Couldn't read ${source} as a photo. Use a JPEG or PNG.`, 1);
}
mkdirSync(outDir, { recursive: true });
const { width, height } = rotated.info;
// 4:5 portrait, longest edge (height) capped at 2000, never enlarged.
const outH = Math.min(2000, height, Math.floor(width / 0.8));
const outW = Math.round(outH * 0.8);

let input = rotated.data;
if (flags.center || flags.height) {
  const [cx, cy] = (flags.center ?? '0.5,0.5').split(',').map(Number);
  const frac = Number(flags.height ?? 1);
  if (![cx, cy, frac].every(Number.isFinite) || frac <= 0 || frac > 1) {
    console.error('bad --center or --height');
    process.exit(2);
  }
  const ch = Math.round(height * frac);
  const cw = Math.min(width, Math.round(ch * 0.8));
  const ch2 = Math.round(cw / 0.8);
  const left = Math.max(0, Math.min(width - cw, Math.round(cx * width - cw / 2)));
  const top = Math.max(0, Math.min(height - ch2, Math.round(cy * height - ch2 / 2)));
  input = await sharp(rotated.data).extract({ left, top, width: cw, height: ch2 }).toBuffer();
}
const meta = await sharp(input).metadata();
const outH2 = Math.min(outH, meta.height);
const outW2 = Math.round(outH2 * 0.8);

await sharp(input)
  .resize({ width: outW2, height: outH2, fit: 'cover', position: flags.position ?? 'attention' })
  .jpeg({ quality: 82 })
  .toFile(out);
console.log(replacing ? `Replaced ${out}` : out);
