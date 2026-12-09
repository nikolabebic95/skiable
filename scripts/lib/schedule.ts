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
  items: ScheduledItem[];
  captures?: { date: string; open?: number[]; closed?: number[] }[];
}

export interface ScheduledItem {
  no: number;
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

export function validateSchedule(s: Schedule, id: string): Schedule {
  const where = `${id}/schedule.yaml`;
  if (!s?.source?.name || !s.source.url || !s.timezone || !s.items?.length) throw new Error(`${where}: needs source.name, source.url, timezone and items`);
  const nos = new Set<number>();
  for (const it of s.items) {
    if (!Number.isInteger(it.no) || !it.name) throw new Error(`${where}: every item needs a numeric "no" and a "name"`);
    if (nos.has(it.no)) throw new Error(`${where}: no. ${it.no} is listed twice`);
    nos.add(it.no);
    if (it.season !== undefined && !SEASON.test(it.season)) throw new Error(`${where}: no. ${it.no} season "${it.season}" is not YYYY-MM-DD..YYYY-MM-DD`);
  }
  for (const c of s.captures ?? []) {
    if (!DATE.test(String(c.date))) throw new Error(`${where}: capture date "${c.date}" is not YYYY-MM-DD`);
    for (const no of [...(c.open ?? []), ...(c.closed ?? [])]) if (!nos.has(no)) throw new Error(`${where}: capture ${c.date} lists unknown no. ${no}`);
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
  return s.items.map((it) => {
    const base = { kind: it.kind ?? 'run', source_name: it.name, sector: it.sector, raw_status: [`no. ${it.no}`, it.difficulty].filter(Boolean).join('; ') };
    const captured = capture?.open?.includes(it.no) ? 'open' : capture?.closed?.includes(it.no) ? 'closed' : undefined;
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
