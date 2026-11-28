import {
  addToCart, cartTotals, loadCart, removeLine, saveCart, setQty,
  type Cart, type CatalogSoap, type Fulfillment,
} from '../lib/cart';
import { formatMoney } from '../../shared/money';
import type { Box } from '../../shared/shipping';

type ShippingJson = { estimated?: boolean; boxes: { name: string; holdsBars: number; price: number }[] };

const root = document.querySelector<HTMLElement>('[data-cart]');
if (root) init(root);

function init(root: HTMLElement) {
  const max = Number(root.dataset.max) || 6;
  const workerUrl = (root.dataset.worker ?? '').replace(/\/$/, '');
  const email = root.dataset.email ?? '';
  const panel = root.querySelector<HTMLElement>('[data-cart-panel]')!;
  const itemsEl = root.querySelector<HTMLElement>('[data-cart-items]')!;
  const footEl = root.querySelector<HTMLElement>('[data-cart-foot]')!;
  const summaryEl = root.querySelector<HTMLElement>('[data-cart-summary]')!;
  const subtotalEl = root.querySelector<HTMLElement>('[data-cart-subtotal]')!;
  const shippingEl = root.querySelector<HTMLElement>('[data-cart-shipping]')!;
  const totalEl = root.querySelector<HTMLElement>('[data-cart-total]')!;
  const troubleEl = root.querySelector<HTMLElement>('[data-cart-trouble]')!;
  const limitEl = root.querySelector<HTMLElement>('[data-cart-limit]')!;
  const checkoutBtn = root.querySelector<HTMLButtonElement>('[data-cart-checkout]')!;
  const radios = [...root.querySelectorAll<HTMLInputElement>('input[name="ghf-fulfillment"]')];

  let storage: Storage | null = null;
  try { storage = window.localStorage; } catch { storage = null; }

  let cart: Cart = loadCart(storage, max);
  let catalog: CatalogSoap[] | null = null;
  let boxes: Box[] = [];
  let estimated = false;
  let dataFailed = false;
  let dataPromise: Promise<void> | null = null;
  let opener: HTMLElement | null = null;
  let checkingOut = false;

  const money = (c: number) => formatMoney(c);

  function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function loadData(): Promise<void> {
    if (catalog && boxes.length) return Promise.resolve();
    if (dataPromise) return dataPromise;
    dataPromise = (async () => {
      try {
        const [c, s] = await Promise.all([fetch('/catalog.json', { cache: 'no-cache' }), fetch('/shipping.json', { cache: 'no-cache' })]);
        if (!c.ok || !s.ok) throw new Error('data');
        const cj = await c.json();
        const sj = (await s.json()) as ShippingJson;
        catalog = cj.soaps as CatalogSoap[];
        estimated = !!sj.estimated;
        boxes = sj.boxes.map((b) => ({ name: b.name, holdsBars: b.holdsBars, priceCents: Math.round(b.price * 100) }));
        dataFailed = false;
      } catch {
        dataFailed = true;
      } finally {
        dataPromise = null;
        render();
      }
    })();
    return dataPromise;
  }

  function updateCount() {
    const bars = cart.lines.reduce((n, l) => n + l.qty, 0);
    const counted = catalog && boxes.length ? cartTotals(cart, catalog, boxes, max).bars : bars;
    document.querySelectorAll<HTMLElement>('[data-cart-count]').forEach((n) => {
      n.textContent = String(counted);
      n.hidden = counted === 0;
    });
    document.querySelectorAll<HTMLElement>('[data-cart-open]').forEach((b) => {
      b.setAttribute('aria-label', counted ? `Open cart, ${counted} ${counted === 1 ? 'bar' : 'bars'}` : 'Open cart');
    });
  }

  function troubleMessage() {
    troubleEl.replaceChildren(
      document.createTextNode('Checkout is having trouble. Email '),
      Object.assign(document.createElement('a'), { href: `mailto:${email}`, textContent: email }),
      document.createTextNode(" and we'll sort it out."),
    );
    troubleEl.hidden = false;
  }

  function clearTrouble() { troubleEl.hidden = true; troubleEl.replaceChildren(); }

  function lineEl(l: { slug: string; qty: number; soap?: CatalogSoap; available: boolean }) {
    const row = el('div', 'ghf-line' + (l.available ? '' : ' ghf-line--gone'));
    const left = el('div');
    left.append(el('div', 'ghf-line__name', l.soap?.name ?? "A soap that's no longer available"));
    if (l.available && l.soap?.scent) left.append(el('div', 'ghf-line__scent', l.soap.scent));
    const controls = el('div', 'ghf-line__controls');
    if (l.available && l.soap) {
      const qty = el('div', 'ghf-qty ghf-qty--sm');
      qty.setAttribute('role', 'group');
      qty.setAttribute('aria-label', `Quantity of ${l.soap.name}`);
      const minus = el('button', undefined, '−');
      minus.type = 'button'; minus.setAttribute('aria-label', 'One fewer');
      minus.dataset.lineStep = '-1'; minus.dataset.slug = l.slug;
      const out = el('output', undefined, String(l.qty));
      const plus = el('button', undefined, '+');
      plus.type = 'button'; plus.dataset.lineStep = '1'; plus.dataset.slug = l.slug;
      if (l.qty >= max) {
        plus.disabled = true;
        plus.setAttribute('aria-label', `One more (limit of ${max})`);
      } else {
        plus.setAttribute('aria-label', 'One more');
      }
      qty.append(minus, out, plus);
      controls.append(qty);
    } else {
      if (l.soap) left.append(el('div', 'ghf-line__scent', 'No longer available'));
    }
    const rm = el('button', 'ghf-btn ghf-btn--text', 'Remove');
    rm.type = 'button'; rm.dataset.lineRemove = l.slug;
    rm.setAttribute('aria-label', `Remove ${l.soap?.name ?? 'unavailable soap'}`);
    controls.append(rm);
    left.append(controls);
    const right = el('div');
    if (l.available && l.soap) {
      const cents = Math.round(l.soap.price * 100);
      right.append(el('div', 'ghf-line__total', money(cents * l.qty)), el('div', 'ghf-line__each', `${money(cents)} each`));
    }
    if (l.available && l.soap?.thumb) {
      const img = el('img', 'ghf-line__photo');
      img.alt = ''; img.src = l.soap.thumb; img.width = 64; img.height = 80;
      row.append(img);
    }
    row.append(left, right);
    return row;
  }

  function render() {
    updateCount();
    const radio = radios.find((r) => r.value === cart.fulfillment);
    if (radio) radio.checked = true;

    if (!catalog || !boxes.length) {
      footEl.hidden = true;
      summaryEl.textContent = '';
      if (dataFailed && cart.lines.length) {
        const p = el('div', 'ghf-drawer__empty');
        const msg = el('p');
        msg.append(document.createTextNode("We couldn't load your cart just now. Email "));
        msg.append(Object.assign(document.createElement('a'), { href: `mailto:${email}`, textContent: email }));
        msg.append(document.createTextNode(' and we will sort it out.'));
        const retry = el('button', 'ghf-btn ghf-btn--secondary', 'Try again');
        retry.type = 'button'; retry.dataset.cartRetry = '';
        p.append(msg, retry);
        itemsEl.replaceChildren(p);
      } else if (!cart.lines.length) {
        itemsEl.replaceChildren(emptyEl(null));
      } else {
        itemsEl.replaceChildren(el('div', 'ghf-drawer__empty', 'Loading your cart...'));
      }
      return;
    }

    const rec = { lines: cart.lines.map((l) => {
      const soap = catalog!.find((s) => s.slug === l.slug);
      return { ...l, soap, available: !!soap && soap.status === 'available' };
    }) };
    const totals = cartTotals(cart, catalog, boxes, max);

    if (!cart.lines.length) {
      const cheapest = catalog.filter((s) => s.status === 'available').map((s) => Math.round(s.price * 100)).sort((a, b) => a - b)[0] ?? null;
      itemsEl.replaceChildren(emptyEl(cheapest));
      footEl.hidden = true;
      summaryEl.textContent = '';
      return;
    }

    itemsEl.replaceChildren(...rec.lines.map(lineEl));
    footEl.hidden = false;
    summaryEl.textContent = `${totals.bars} ${totals.bars === 1 ? 'bar' : 'bars'}`;
    subtotalEl.textContent = money(totals.subtotalCents);
    if (cart.fulfillment === 'pickup') {
      shippingEl.textContent = 'Free';
    } else if (estimated && totals.bars > 0) {
      shippingEl.replaceChildren(Object.assign(el('span', 'ghf-placeholder ghf-placeholder--inline'), { textContent: money(totals.shippingCents) }));
    } else {
      shippingEl.textContent = money(totals.shippingCents);
    }
    totalEl.textContent = money(totals.totalCents);
    limitEl.hidden = totals.atLimit.length === 0;
    checkoutBtn.disabled = checkingOut || totals.bars === 0;
    checkoutBtn.textContent = checkingOut ? 'Opening checkout...' : 'Checkout';
  }

  function emptyEl(cheapestCents: number | null) {
    const box = el('div', 'ghf-drawer__empty');
    box.append(el('p', undefined, cheapestCents === null ? 'Nothing here yet.' : `Nothing here yet. Bars are ${money(cheapestCents)} and ship together.`));
    const keep = el('button', 'ghf-btn ghf-btn--secondary', 'Keep shopping');
    keep.type = 'button'; keep.dataset.cartClose = '';
    box.append(keep);
    return box;
  }

  function commit(next: Cart, pressed?: { slug: string; kind: 'step-1' | 'step1' | 'remove' }) {
    cart = next;
    saveCart(storage, cart);
    clearTrouble();
    render();
    if (pressed) restoreFocus(pressed);
  }

  // render() replaces the pressed button; put focus back on the same control or the nearest one.
  function restoreFocus(p: { slug: string; kind: 'step-1' | 'step1' | 'remove' }) {
    const slug = CSS.escape(p.slug);
    const sel = p.kind === 'remove' ? `[data-line-remove="${slug}"]`
      : `[data-line-step="${p.kind === 'step1' ? '1' : '-1'}"][data-slug="${slug}"]`;
    const target = [sel, `[data-line-remove="${slug}"]`]
      .map((s) => panel.querySelector<HTMLButtonElement>(s))
      .find((n) => n && !n.disabled);
    (target ?? panel.querySelector<HTMLElement>('[data-cart-items] button, [data-cart-close]') ?? panel).focus();
  }

  // Drawer open / close, focus in and back, Escape, Tab trap.
  function isOpen() { return root.classList.contains('is-open'); }
  function open(from?: HTMLElement | null) {
    if (isOpen()) return;
    opener = from ?? (document.activeElement as HTMLElement | null);
    root.classList.add('is-open');
    document.body.style.overflow = 'hidden';
    render();
    void loadData();
    panel.focus();
  }
  function close() {
    if (!isOpen()) return;
    root.classList.remove('is-open');
    document.body.style.overflow = '';
    (opener && document.contains(opener) ? opener : document.querySelector<HTMLElement>('[data-cart-open]'))?.focus();
    opener = null;
  }
  function focusables() {
    return [...panel.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled])')].filter((n) => n.offsetParent !== null);
  }

  document.addEventListener('keydown', (e) => {
    if (!isOpen()) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'Tab') {
      const f = focusables();
      if (!f.length) { e.preventDefault(); panel.focus(); return; }
      const first = f[0], last = f[f.length - 1];
      const active = document.activeElement;
      if (!panel.contains(active)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); return; }
      if (e.shiftKey && (active === first || active === panel)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
    }
  });

  // Page-level steppers (product page): adjust the displayed number only.
  function stepPage(group: HTMLElement, delta: number) {
    const out = group.querySelector('output');
    const gmax = Number(group.dataset.qtyMax) || max;
    if (!out) return;
    const next = Math.min(gmax, Math.max(1, (parseInt(out.textContent ?? '1', 10) || 1) + delta));
    out.textContent = String(next);
    syncPageStepper(group);
  }
  function syncPageStepper(group: HTMLElement) {
    const out = group.querySelector('output');
    const gmax = Number(group.dataset.qtyMax) || max;
    const v = parseInt(out?.textContent ?? '1', 10) || 1;
    const minus = group.querySelector<HTMLButtonElement>('[data-qty-step="-1"]');
    const plus = group.querySelector<HTMLButtonElement>('[data-qty-step="1"]');
    if (minus) minus.disabled = v <= 1;
    if (plus) plus.disabled = v >= gmax;
  }
  document.querySelectorAll<HTMLElement>('[data-qty-for]').forEach(syncPageStepper);
  const statusEl = document.querySelector<HTMLElement>('[data-cart-status]');
  function announce(msg: string) {
    if (!statusEl) return;
    statusEl.textContent = '';
    setTimeout(() => { statusEl.textContent = msg; }, 30);
  }

  document.addEventListener('click', (e) => {
    const t = e.target as Element | null;
    if (!t) return;

    const addBtn = t.closest<HTMLElement>('[data-add-to-cart]');
    if (addBtn) {
      const slug = addBtn.dataset.slug;
      if (!slug) return;
      let qty = 1;
      const from = addBtn.dataset.qtyFrom;
      if (from) {
        const out = document.querySelector<HTMLElement>(`[data-qty-for="${CSS.escape(from)}"] output`);
        qty = parseInt(out?.textContent ?? '1', 10) || 1;
      }
      const before = cart.lines.find((l) => l.slug === slug)?.qty ?? 0;
      cart = addToCart(cart, slug, qty, max);
      const after = cart.lines.find((l) => l.slug === slug)?.qty ?? 0;
      const label = addBtn.getAttribute('aria-label')?.replace(/^Add /, '').replace(/ to cart$/, '') ?? document.querySelector('h1')?.textContent ?? 'soap';
      const total = cart.lines.reduce((n, l) => n + l.qty, 0);
      announce(after === before
        ? `${label}: limit of ${max} per scent reached. ${total} in your cart.`
        : `Added ${after - before} ${label} to your cart. ${total} ${total === 1 ? 'bar' : 'bars'} in your cart.`);
      saveCart(storage, cart);
      clearTrouble();
      open(addBtn);
      render();
      return;
    }

    if (t.closest('[data-cart-open]')) { open(t.closest<HTMLElement>('[data-cart-open]')); return; }
    if (t.closest('[data-cart-close]')) { close(); return; }
    if (t.closest('[data-cart-retry]')) { void loadData(); return; }

    const pageStep = t.closest<HTMLElement>('[data-qty-step]');
    if (pageStep) {
      const group = pageStep.closest<HTMLElement>('[data-qty-for]');
      if (group) stepPage(group, Number(pageStep.dataset.qtyStep) || 0);
      return;
    }

    const lineStep = t.closest<HTMLElement>('[data-line-step]');
    if (lineStep && lineStep.dataset.slug) {
      const slug = lineStep.dataset.slug;
      const cur = cart.lines.find((l) => l.slug === slug)?.qty ?? 0;
      const delta = Number(lineStep.dataset.lineStep);
      if (delta > 0 && cur >= max) return;
      commit(setQty(cart, slug, cur + delta, max), { slug, kind: delta > 0 ? 'step1' : 'step-1' });
      return;
    }

    const rm = t.closest<HTMLElement>('[data-line-remove]');
    if (rm?.dataset.lineRemove) { commit(removeLine(cart, rm.dataset.lineRemove), { slug: rm.dataset.lineRemove, kind: 'remove' }); return; }

    if (t.closest('[data-cart-checkout]')) { void checkout(); }
  });

  radios.forEach((r) => r.addEventListener('change', () => {
    if (r.checked) commit({ ...cart, fulfillment: r.value as Fulfillment });
  }));

  // Another tab changed the cart.
  window.addEventListener('storage', (e) => {
    if (e.key !== null && e.key !== 'ghf-cart-v1') return;
    cart = loadCart(storage, max);
    render();
  });

  async function checkout() {
    if (checkingOut || !catalog) return;
    const totals = cartTotals(cart, catalog, boxes, max);
    if (totals.bars === 0) return;
    const available = new Set(catalog.filter((s) => s.status === 'available').map((s) => s.slug));
    const items = cart.lines.filter((l) => available.has(l.slug)).map((l) => ({ slug: l.slug, qty: l.qty }));
    clearTrouble();
    checkingOut = true;
    render();
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 10000);
    try {
      const res = await fetch(`${workerUrl}/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items, fulfillment: cart.fulfillment }),
        signal: ctl.signal,
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const data = await res.json();
      if (!data || typeof data.url !== 'string' || new URL(data.url).protocol !== 'https:') throw new Error('no url');
      location.assign(data.url);
      return; // leave the button busy while the browser navigates
    } catch {
      troubleMessage();
    } finally {
      clearTimeout(timer);
    }
    checkingOut = false;
    render();
  }

  // pageshow: restoring from Stripe's back button must not leave a busy button.
  window.addEventListener('pageshow', (e) => {
    if ((e as PageTransitionEvent).persisted) { checkingOut = false; cart = loadCart(storage, max); render(); }
  });

  updateCount();
  if (cart.lines.length) void loadData();
}
