export type Box = { name: string; holdsBars: number; priceCents: number };
export type Packing = { boxes: { name: string; count: number }[]; totalCents: number };

type Result = { counts: number[]; total: number };

function best(bars: number, sorted: Box[], i: number): Result | null {
  if (bars <= 0) return { counts: sorted.map(() => 0), total: 0 };
  if (i >= sorted.length) return null;
  const box = sorted[i];
  const max = Math.ceil(bars / box.holdsBars);
  let winner: Result | null = null;
  for (let c = 0; c <= max; c++) {
    const rest = best(bars - c * box.holdsBars, sorted, i + 1);
    if (!rest) continue;
    const total = rest.total + c * box.priceCents;
    if (!winner || total < winner.total) {
      const counts = rest.counts.slice();
      counts[i] = c;
      winner = { counts, total };
    }
  }
  return winner;
}

export function packBoxes(bars: number, boxes: Box[]): Packing {
  if (bars <= 0) return { boxes: [], totalCents: 0 };
  const usable = boxes.filter(
    (b) => Number.isFinite(b.holdsBars) && b.holdsBars >= 1 && Number.isFinite(b.priceCents) && b.priceCents >= 0,
  );
  const sorted = usable.sort((a, b) => b.holdsBars - a.holdsBars);
  const result = best(bars, sorted, 0);
  if (!result) return { boxes: [], totalCents: 0 };
  return {
    boxes: sorted
      .map((b, i) => ({ name: b.name, count: result.counts[i] }))
      .filter((b) => b.count > 0),
    totalCents: result.total,
  };
}
