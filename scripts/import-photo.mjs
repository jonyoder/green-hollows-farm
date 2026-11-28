// Usage: node scripts/import-photo.mjs <source.jpg> <slug> [--index N] [--position P] [--out-dir DIR]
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
const args = process.argv.slice(2);
const flags = {};
const positional = [];
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith('--')) flags[args[i].slice(2)] = args[++i];
  else positional.push(args[i]);
}
const [source, slug] = positional;

if (!source || !slug) {
  console.error('usage: node scripts/import-photo.mjs <source.jpg> <slug> [--index N] [--position P] [--center X,Y --height H] [--out-dir DIR]');
  process.exit(2);
}
if (!existsSync(source)) {
  console.error(`source not found: ${source}`);
  process.exit(1);
}

const outDir = flags['out-dir'] ?? join(root, 'src/content/soaps/_photos');
mkdirSync(outDir, { recursive: true });
const out = join(outDir, `${slug}${flags.index ? `-${flags.index}` : ''}.jpg`);

const rotated = await sharp(source).rotate().toBuffer({ resolveWithObject: true });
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
console.log(out);
