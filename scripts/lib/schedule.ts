import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { RESORTS_DIR } from './resorts.ts';
import type { ItemKind, SourceItem } from './types.ts';

/**
 * Hand-transcribed status for items no fetchable source publishes (resorts/<id>/schedule.yaml).
 * Each item's state comes from a capture for today's date in the resort's timezone, else from its season:
 * open from the first to the last day (inclusive), closed outside it or when no season is announced.
 */
export interface Schedule {
  source: { name: string; url: string };
  timezone: string;
  /** Match items to the map by their number (OSM piste ref) before their name; set when the map's refs are the official numbers. */
  match_by_number?: boolean;
  items: ScheduledItem[];
  /** Items listed by their ref (see captureRef). */
  captures?: { date: string; open?: (number | string)[]; closed?: (number | string)[] }[];
}

export interface ScheduledItem {
  /** The official number; with match_by_number also the item's source_id. */
  no?: number;
  /** How captures name this item, when the number alone can't (repeated or missing in the official list); also its source_id. */
  ref?: string;
  name: string;
  kind?: ItemKind;
  difficulty?: string;
  sector?: string;
  /** "YYYY-MM-DD..YYYY-MM-DD", or absent when the resort lists no season. */
  season?: string;
}

export function loadSchedule(id: string): Schedule | null {
  const file = join(RESORTS_DIR, id, 'schedule.yaml');
  return existsSync(file) ? validateSchedule(parseYaml(readFileSync(file, 'utf8')) as Schedule, id) : null;
}

const SEASON = /^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** What captures list an item by: its `ref`, else its number (lifts as "L<no>", so they don't clash with runs). */
export function captureRef(it: ScheduledItem): string {
  return it.ref ?? (it.kind === 'lift' ? `L${it.no}` : String(it.no));
}

export function validateSchedule(s: Schedule, id: string): Schedule {
  const where = `${id}/schedule.yaml`;
  if (!s?.source?.name || !s.source.url || !s.timezone || !s.items?.length) throw new Error(`${where}: needs source.name, source.url, timezone and items`);
  const refs = new Set<string>();
  for (const it of s.items) {
    if (!it.name) throw new Error(`${where}: every item needs a "name"`);
    if (it.no !== undefined && !Number.isInteger(it.no)) throw new Error(`${where}: ${it.name}: "no" must be a whole number`);
    if (it.no === undefined && !it.ref) throw new Error(`${where}: ${it.name} needs a "no" or a "ref"`);
    const ref = captureRef(it);
    if (refs.has(ref)) throw new Error(`${where}: ${ref} is listed twice; give the repeats a "ref"`);
    refs.add(ref);
    if (it.season !== undefined && !SEASON.test(it.season)) throw new Error(`${where}: ${ref} season "${it.season}" is not YYYY-MM-DD..YYYY-MM-DD`);
  }
  for (const c of s.captures ?? []) {
    if (!DATE.test(String(c.date))) throw new Error(`${where}: capture date "${c.date}" is not YYYY-MM-DD`);
    for (const ref of [...(c.open ?? []), ...(c.closed ?? [])]) if (!refs.has(String(ref))) throw new Error(`${where}: capture ${c.date} lists unknown ${ref}`);
  }
  return s;
}

/** The calendar date at `now` in `timeZone`, as YYYY-MM-DD. */
export function localDate(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function scheduledItems(s: Schedule, now: Date): SourceItem[] {
  const today = localDate(now, s.timezone);
  const capture = s.captures?.find((c) => String(c.date) === today);
  const listed = (refs: (number | string)[] | undefined, ref: string) => !!refs?.some((r) => String(r) === ref);
  return s.items.map((it) => {
    const ref = captureRef(it);
    const sourceId = it.ref ?? (s.match_by_number && it.no !== undefined ? String(it.no) : undefined);
    const base = {
      kind: it.kind ?? 'run',
      source_name: it.name,
      ...(sourceId ? { source_id: sourceId } : {}),
      sector: it.sector,
      raw_status: [it.no !== undefined ? `no. ${it.no}` : undefined, it.difficulty].filter(Boolean).join('; '),
    };
    const captured = listed(capture?.open, ref) ? 'open' : listed(capture?.closed, ref) ? 'closed' : undefined;
    if (captured) return { ...base, status: captured, basis: `as captured by hand on ${today}` };
    const [, from, to] = it.season?.match(SEASON) ?? [];
    if (!from) return { ...base, status: 'closed', basis: 'no season announced' };
    return { ...base, status: from <= today && today <= to ? 'open' : 'closed', basis: `by season dates, ${from} to ${to}` };
  });
}

/** Adds scheduled items that no live source reported (same kind and name), so live status always wins. */
export function withSchedule(live: SourceItem[], scheduled: SourceItem[]): SourceItem[] {
  const reported = new Set(live.map((i) => `${i.kind}:${i.source_name.toLowerCase()}`));
  return [...live, ...scheduled.filter((i) => !reported.has(`${i.kind}:${i.source_name.toLowerCase()}`))];
}
