// Shared by the Japanese resorts whose own web page is the source.
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { Hours, ItemStatus, SourceItem } from '../../scripts/lib/types.ts';

export type State = { status: ItemStatus; basis?: string };

/** NFKC because names and times mix full-width and plain characters ("第１ペアＡＢ", "9：00"). */
export const clean = (s: string | undefined) => (s ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim();

/** "8:30〜15:00" */
export const hoursOf = (s: string): Hours | undefined => parseTimeRange(clean(s).replace(/[〜~]/g, '-'));

/** The items, unless not one of them has a state we know: then the page has changed. */
export function withStates(items: SourceItem[], what: string): SourceItem[] {
  if (!items.some((i) => i.status !== 'unknown')) throw new Error(`${what}: none with a known state on the page`);
  return items;
}

/**
 * For a list the resort last changed on another day than `today` (both YYYY-MM-DD), because staff update it by hand in
 * the morning: a lift that ran then isn't known to run now. An open run most likely still is, so it only says how old
 * that is. Closed stays closed.
 */
export function onlyFromToday(items: SourceItem[], changed: string | undefined, today: string | undefined): SourceItem[] {
  if (!changed || !today || changed === today) return items;
  return items.map((i) => {
    if (i.status !== 'open') return i;
    if (i.kind === 'lift') return { ...i, status: 'unknown', basis: `not updated since ${changed}` };
    return { ...i, basis: [i.basis, `as of ${changed}`].filter(Boolean).join(', ') };
  });
}
