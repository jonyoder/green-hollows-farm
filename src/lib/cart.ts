import { toCents } from '../../shared/money';
import { packBoxes, type Box } from '../../shared/shipping';

export type CartLine = { slug: string; qty: number };
export type Fulfillment = 'ship' | 'pickup';
export type Cart = { lines: CartLine[]; fulfillment: Fulfillment };
export type CatalogSoap = {
  slug: string;
  name: string;
  price: number;
  currency: string;
  status: 'available' | 'sold-out' | 'hidden';
};

export const CART_KEY = 'ghf-cart-v1';

const emptyCart = (): Cart => ({ lines: [], fulfillment: 'ship' });

export function loadCart(storage: Pick<Storage, 'getItem'> | null): Cart {
  try {
    if (!storage) return emptyCart();
    const raw = storage.getItem(CART_KEY);
    if (!raw) return emptyCart();
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.lines)) return emptyCart();
    const lines: CartLine[] = [];
    for (const l of data.lines) {
      if (!l || typeof l.slug !== 'string' || !Number.isInteger(l.qty) || l.qty < 1) return emptyCart();
      lines.push({ slug: l.slug, qty: l.qty });
    }
    const fulfillment: Fulfillment = data.fulfillment === 'pickup' ? 'pickup' : 'ship';
    return { lines, fulfillment };
  } catch {
    return emptyCart();
  }
}

export function saveCart(storage: Pick<Storage, 'setItem'> | null, cart: Cart): void {
  try {
    storage?.setItem(CART_KEY, JSON.stringify(cart));
  } catch {
    // storage full or unavailable: the cart simply isn't persisted
  }
}

export function setQty(cart: Cart, slug: string, qty: number, max: number): Cart {
  const rest = cart.lines.filter((l) => l.slug !== slug);
  if (qty <= 0) return { ...cart, lines: rest };
  const clamped = Math.min(Math.floor(qty), max);
  const exists = cart.lines.some((l) => l.slug === slug);
  const lines = exists
    ? cart.lines.map((l) => (l.slug === slug ? { slug, qty: clamped } : l))
    : [...cart.lines, { slug, qty: clamped }];
  return { ...cart, lines };
}

export function addToCart(cart: Cart, slug: string, qty: number, max: number): Cart {
  const current = cart.lines.find((l) => l.slug === slug)?.qty ?? 0;
  return setQty(cart, slug, current + qty, max);
}

export function removeLine(cart: Cart, slug: string): Cart {
  return { ...cart, lines: cart.lines.filter((l) => l.slug !== slug) };
}

export function reconcileCart(
  cart: Cart,
  catalog: CatalogSoap[],
): { lines: (CartLine & { soap?: CatalogSoap; available: boolean })[] } {
  return {
    lines: cart.lines.map((l) => {
      const soap = catalog.find((s) => s.slug === l.slug);
      return { ...l, soap, available: !!soap && soap.status === 'available' };
    }),
  };
}

export function cartTotals(cart: Cart, catalog: CatalogSoap[], boxes: Box[], max: number) {
  const lines = reconcileCart(cart, catalog).lines.filter((l) => l.available && l.soap);
  const bars = lines.reduce((n, l) => n + l.qty, 0);
  const subtotalCents = lines.reduce((n, l) => n + l.qty * toCents(l.soap!.price), 0);
  const shippingCents = cart.fulfillment === 'ship' ? packBoxes(bars, boxes).totalCents : 0;
  const atLimit = lines.filter((l) => l.qty === max).map((l) => l.slug);
  return { bars, subtotalCents, shippingCents, totalCents: subtotalCents + shippingCents, atLimit };
}
