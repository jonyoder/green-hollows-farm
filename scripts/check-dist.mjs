// Post-build guard: run `npm run build && npm run check`. Exits 1 on any failure.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dist = new URL('../dist/', import.meta.url).pathname;
// Font and stroke terms are scanned in html, css, js and svg; copy terms in html only.
const assetBanned = ['fonts.googleapis.com', 'fonts.gstatic.com', 'non-scaling-stroke'];
const banned = [
  'synthetic dyes',
  'natural fragrances',
  ...assetBanned,
  'back in spring',
  'this winter',
  'test_TBD',
];

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const failures = [];
if (!existsSync(dist)) {
  console.error('dist/ missing: run npm run build first');
  process.exit(1);
}
const rel = (f) => f.slice(dist.length);

const all = walk(dist);
const pages = all.filter((f) => f.endsWith('.html'));
if (pages.length < 5) failures.push(`only ${pages.length} html page(s) in dist (expected at least 5)`);

for (const file of all.filter((f) => /\.(css|js|svg)$/.test(f))) {
  const lower = readFileSync(file, 'utf8').toLowerCase();
  for (const term of assetBanned) {
    if (lower.includes(term)) failures.push(`${rel(file)}: contains "${term}"`);
  }
}

for (const file of pages) {
  const html = readFileSync(file, 'utf8');
  const lower = html.toLowerCase();
  for (const term of banned) {
    if (lower.includes(term.toLowerCase())) failures.push(`${rel(file)}: contains "${term}"`);
  }
  if (!html.includes('<meta property="og:image"')) failures.push(`${rel(file)}: missing og:image`);
}

for (const json of ['catalog.json', 'shipping.json']) {
  const p = join(dist, json);
  if (!existsSync(p)) {
    failures.push(`${json}: missing`);
    continue;
  }
  try {
    JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    failures.push(`${json}: unparsable`);
  }
}

if (failures.length) {
  console.error(failures.join('\n'));
  console.error(`\n${failures.length} guard failure(s)`);
  process.exit(1);
}
console.log('dist guard: ok');
