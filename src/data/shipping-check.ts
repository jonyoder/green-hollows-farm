// Plain checks on src/data/shipping.json so a typo fails the tests, not a customer's checkout.
export function shippingDataProblems(data: { boxes?: Array<{ name?: string; holdsBars?: number; price?: number }> }): string[] {
  const problems: string[] = [];
  const boxes = data.boxes ?? [];
  if (boxes.length === 0) problems.push('shipping.json needs at least one box');
  boxes.forEach((b, i) => {
    const label = `box ${i + 1} (${b.name ?? 'unnamed'})`;
    if (!Number.isInteger(b.holdsBars) || (b.holdsBars as number) < 1) problems.push(`${label}: holdsBars must be a whole number, 1 or more`);
    if (typeof b.price !== 'number' || !(b.price > 0)) problems.push(`${label}: price must be more than 0`);
  });
  return problems;
}
