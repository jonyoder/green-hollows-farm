import type { CatalogSoap } from '../../src/lib/cart';
import type { Box } from '../../shared/shipping';
import { toCents } from '../../shared/money';

export type CatalogData = { soaps: CatalogSoap[]; boxes: Box[] };

async function getJson(url: string): Promise<any> {
  const cache = (globalThis as any).caches?.default as Cache | undefined;
  const key = new Request(url);
  const hit = await cache?.match(key);
  if (hit) return hit.json();
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  const body = await res.text();
  const json = JSON.parse(body);
  try {
    await cache?.put(
      key,
      new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=60' } }),
    );
  } catch {
    // A cache write failure must not fail the request.
  }
  return json;
}

export async function fetchCatalog(origin: string): Promise<CatalogData> {
  const [cat, ship] = await Promise.all([getJson(`${origin}/catalog.json`), getJson(`${origin}/shipping.json`)]);
  if (!Array.isArray(cat?.soaps) || !Array.isArray(ship?.boxes)) throw new Error('malformed catalog');
  return {
    soaps: cat.soaps,
    boxes: ship.boxes.map((b: { name: string; holdsBars: number; price: number }) => ({
      name: b.name,
      holdsBars: b.holdsBars,
      priceCents: toCents(b.price),
    })),
  };
}
