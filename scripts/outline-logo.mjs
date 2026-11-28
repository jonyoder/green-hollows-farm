// Outlines the seal's arc text so the shipped SVG needs no font.
// Source art and Luminari are local-only; run on a Mac:  node scripts/outline-logo.mjs <logo-source-dir>
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import opentype from 'opentype.js';

const SRC = process.argv[2];
if (!SRC) {
  console.error('Usage: node scripts/outline-logo.mjs <logo-source-dir>  (directory containing logo-full.svg)');
  process.exit(1);
}
const FONT = '/System/Library/Fonts/Supplemental/Luminari.ttf';
const OUT = new URL('../src/assets/logo/', import.meta.url).pathname;

const TEXT = 'Green Hollows Farm';
const SIZE = 42;
const SPACING = 2;
const STROKE = 1.1;

const svg = readFileSync(`${SRC}/logo-full.svg`, 'utf8');
const m = svg.match(/<path id="ghf-arc"[^>]* d="M([\d.]+),([\d.]+) A([\d.]+),([\d.]+) 0 0 1 ([\d.]+),([\d.]+)"/);
if (!m) throw new Error('arc path not found');
const [x1, y1, r, , x2, y2] = m.slice(1).map(Number);
// Centre of the small arc that bows upward (sweep=1) between the two points.
const half = Math.hypot(x2 - x1, y2 - y1) / 2;
const cx = (x1 + x2) / 2;
const cy = y1 + Math.sqrt(r * r - half * half);

const font = opentype.parse(readFileSync(FONT).buffer.slice(0));
const scale = SIZE / font.unitsPerEm;
const glyphs = font.stringToGlyphs(TEXT);
const adv = glyphs.map((g, i) => {
  const kern = i < glyphs.length - 1 ? font.getKerningValue(g, glyphs[i + 1]) * scale : 0;
  return g.advanceWidth * scale + kern + SPACING;
});
const total = adv.reduce((a, b) => a + b, 0) - SPACING;

let pos = -total / 2; // arc-length offset from the top centre
const paths = glyphs.map((g, i) => {
  const mid = pos + (g.advanceWidth * scale) / 2;
  pos += adv[i];
  const theta = mid / r; // radians clockwise from top
  const px = cx + r * Math.sin(theta);
  const py = cy - r * Math.cos(theta);
  const deg = (theta * 180) / Math.PI;
  const gx = -(g.advanceWidth * scale) / 2;
  const d = g.getPath(gx, 0, SIZE).toPathData(2);
  if (!d) return '';
  return `    <path transform="translate(${px.toFixed(2)} ${py.toFixed(2)}) rotate(${deg.toFixed(3)})" d="${d}"/>`;
}).filter(Boolean);

const group = `  <g fill="currentColor" stroke="currentColor" stroke-width="${STROKE}" stroke-linejoin="round">\n${paths.join('\n')}\n  </g>`;
const out = svg
  .replace(/<defs>[\s\S]*?<\/defs>\s*/, '')
  .replace(/<text[\s\S]*?<\/text>/, group);
mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}logo-full.svg`, out);
copyFileSync(`${SRC}/logo-mark.svg`, `${OUT}logo-mark.svg`);
console.log(`wrote logo-full.svg (${paths.length} glyphs) and logo-mark.svg`);
