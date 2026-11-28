// src/lib/cart.ts is shared with the browser and names the DOM `Storage` type,
// which the Workers lib does not define. Minimal structural stand-in.
interface Storage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
