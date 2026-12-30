// The list of resorts, with a field to search it.
import type { ResortIndexEntry } from '../../scripts/lib/types.ts';
import { searchResorts } from './resort-search.ts';
import { el, onSheetClose, openSheet } from './ui.ts';

export type ListedResort = ResortIndexEntry & { km?: number };

/** `resorts` are listed in the given order until something is typed. */
export function openResortPicker(resorts: ListedResort[], currentId: string | undefined, pick: (r: ResortIndexEntry) => void): void {
  const input = el('input', {
    type: 'search',
    'aria-label': 'Search for a resort',
    placeholder: 'Search resorts or villages',
    enterkeyhint: 'go',
    autocomplete: 'off',
    autocapitalize: 'off',
    autocorrect: 'off',
    spellcheck: 'false',
    oninput: () => update(),
  });
  const clear = el('button', { class: 'clear', 'aria-label': 'Clear search', onclick: () => clearSearch() }, '✕');
  const found = el('p', { role: 'status' });
  const list = el('ul', { class: 'resort-list' });
  let best: ListedResort | undefined;

  function update(): void {
    const typed = input.value.trim();
    const matches = searchResorts(resorts, typed);
    best = typed ? matches[0]?.resort : undefined;
    clear.hidden = !input.value;
    // Seen only when nothing is found; otherwise it's for screen readers, as the list speaks for itself.
    found.className = typed && !matches.length ? '' : 'visually-hidden';
    found.textContent = !typed ? '' : matches.length ? `${matches.length} ${matches.length === 1 ? 'resort' : 'resorts'} found` : `No resort found for “${typed}”. Try part of its name, a village or a country.`;
    list.replaceChildren(...matches.map(({ resort, via }) => row(resort, via)));
    list.closest('.sheet-card')?.scrollTo(0, 0);
  }

  function row(r: ListedResort, via?: string): HTMLElement {
    const details = [via && `Matches “${via}”`, r.country, r.km !== undefined && `${r.km < 10 ? r.km.toFixed(1) : Math.round(r.km)} km away`];
    return el(
      'li',
      { class: [r.id === currentId && 'current', r === best && 'best'].filter(Boolean).join(' ') || undefined },
      el(
        'button',
        { class: 'resort-pick', 'aria-current': r.id === currentId ? 'true' : undefined, onclick: () => pick(r) },
        el('span', { class: 'resort-title' }, r.name),
        el('span', { class: 'muted' }, details.filter(Boolean).join(' · ')),
      ),
    );
  }

  function clearSearch(): void {
    input.value = '';
    update();
    input.focus();
  }

  /** Enter goes to the best match, the arrow keys walk through the list and Escape clears the field. */
  function onKey(e: KeyboardEvent): void {
    if (e.isComposing) return; // still choosing characters, e.g. in Japanese
    if (e.key === 'Enter' && e.target === input && best) pick(best);
    else if (e.key === 'Escape' && input.value) clearSearch();
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const stops = [input, ...list.querySelectorAll('button')];
      stops[stops.indexOf(document.activeElement as HTMLButtonElement) + (e.key === 'ArrowDown' ? 1 : -1)]?.focus();
    } else return;
    e.preventDefault();
  }

  openSheet('Resorts', el('div', { onkeydown: onKey as EventListener }, el('div', { class: 'resort-search' }, input, clear), found, list));
  update();
  keepAboveKeyboard();
  // On a phone the keyboard would cover half of the list before anyone asked for it.
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) input.focus();
}

/** Phones lay the keyboard over the page without resizing it, so the sheet has to make room itself. */
function keepAboveKeyboard(): void {
  const sheet = document.getElementById('sheet')!;
  const view = window.visualViewport;
  const fit = () => {
    if (!view || view.scale > 1.01) return; // zoomed in, not covered
    sheet.style.setProperty('--covered-top', `${view.offsetTop}px`);
    sheet.style.setProperty('--covered-bottom', `${Math.max(0, sheet.clientHeight - view.offsetTop - view.height)}px`);
  };
  sheet.classList.add('searchable');
  fit();
  view?.addEventListener('resize', fit);
  view?.addEventListener('scroll', fit);
  onSheetClose(() => {
    view?.removeEventListener('resize', fit);
    view?.removeEventListener('scroll', fit);
    sheet.classList.remove('searchable');
  });
}
