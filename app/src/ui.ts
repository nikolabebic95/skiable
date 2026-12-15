// Tiny DOM helpers: element builder (text is always set as text, never parsed as HTML), the bottom
// sheet and the warning banners.

type Child = Node | string | false | null | undefined;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | boolean | EventListener | undefined> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (typeof v === 'function') node.addEventListener(k.replace(/^on/, ''), v);
    else if (v === true) node.setAttribute(k, '');
    else node.setAttribute(k, v);
  }
  for (const c of children) if (c !== false && c !== null && c !== undefined) node.append(c);
  return node;
}

const sheet = () => document.getElementById('sheet')!;
let sheetCleanup: (() => void) | undefined;

/** Runs `fn` once when the current sheet closes or is replaced. */
export function onSheetClose(fn: () => void): void {
  const prev = sheetCleanup;
  sheetCleanup = () => {
    prev?.();
    fn();
  };
}

function runSheetCleanup(): void {
  const fn = sheetCleanup;
  sheetCleanup = undefined;
  fn?.();
}

export function openSheet(title: string, ...content: Child[]): void {
  showSheet(false, title, content);
}

/** A shorter sheet that leaves the map above it visible and usable (pan, zoom, tap another feature). */
export function openPeekSheet(title: string, ...content: Child[]): void {
  showSheet(true, title, content);
}

function showSheet(peek: boolean, title: string, content: Child[]): void {
  runSheetCleanup();
  const s = sheet();
  s.classList.toggle('peek', peek);
  s.replaceChildren(
    el(
      'div',
      { class: 'sheet-card', role: 'dialog', 'aria-label': title },
      el('div', { class: 'sheet-head' }, el('h2', {}, title), el('button', { class: 'close', 'aria-label': 'Close', onclick: closeSheet }, '✕')),
      el('div', { class: 'sheet-body' }, ...content),
    ),
  );
  s.hidden = false;
}

export function closeSheet(): void {
  runSheetCleanup();
  sheet().hidden = true;
  sheet().replaceChildren();
}

export function sheetOpen(): boolean {
  return !sheet().hidden;
}

export type BannerLevel = 'warn' | 'error' | 'info';

/** Replaces all banners. Each banner is a line of text with an optional big action button. */
export function setBanners(items: { level: BannerLevel; text: string; action?: { label: string; run: () => void } }[]): void {
  const host = document.getElementById('banners')!;
  host.replaceChildren(
    ...items.map((b) =>
      el(
        'div',
        { class: `banner ${b.level}`, role: b.level === 'error' ? 'alert' : 'status' },
        el('span', {}, b.text),
        b.action && el('button', { onclick: b.action.run }, b.action.label),
      ),
    ),
  );
}

let toastTimer: number | undefined;
export function toast(text: string): void {
  const t = document.getElementById('toast')!;
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (t.hidden = true), 3500);
}
