// One-off: favicons from the mark, and the default OG image. Run: node scripts/make-icons.mjs
import sharp from 'sharp';
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';

const root = new URL('../', import.meta.url).pathname;
const markSvg = readFileSync(`${root}src/assets/logo/logo-mark.svg`, 'utf8');
const ink = markSvg.replaceAll('currentColor', '#1f1a17');
writeFileSync(`${root}public/favicon.svg`, ink);
await sharp(Buffer.from(ink), { density: 300 }).resize(32, 32).png().toFile(`${root}public/favicon-32.png`);
await sharp(Buffer.from(ink), { density: 300 })
  .resize(140, 140)
  .extend({ top: 20, bottom: 20, left: 20, right: 20, background: '#f4ebdd' })
  .flatten({ background: '#f4ebdd' })
  .png()
  .toFile(`${root}public/apple-touch-icon.png`);
await sharp(`${homedir()}/Downloads/Soap/PXL_20261120_122315179~2.jpg`)
  .rotate()
  .resize(1200, 630, { fit: 'cover', position: 'attention' })
  .jpeg({ quality: 82 })
  .toFile(`${root}public/og.jpg`);
console.log('icons and og.jpg written');
