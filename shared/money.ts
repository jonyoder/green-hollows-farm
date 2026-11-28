export function toCents(dollars: number): number {
  return Math.round(dollars * 100);
}

export function formatMoney(cents: number): string {
  const whole = cents % 100 === 0;
  const dollars = cents / 100;
  return whole ? `$${dollars}` : `$${dollars.toFixed(2)}`;
}
