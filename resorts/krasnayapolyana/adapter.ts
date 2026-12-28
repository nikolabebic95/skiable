import { widest } from '../../scripts/lib/hours.ts';
import type { Hours, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { jsonAfter } from '../_shared/next-flight.ts';

// Sources: the data behind https://krasnayapolyanaresort.ru/lifts and /ski-slopes (see resort.yaml). Every
// lift and run has a state and the time it was last changed.

interface Entry {
  code: string | null;
  external_id: string;
  operation_state: string;
  date_updated: string | null;
  translations: { title?: string; name?: string }[];
  morning_open_winter?: string | null;
  last_climb_up_winter?: string | null;
  last_climb_down_winter?: string | null;
  morning_open?: string | null;
  morning_close?: string | null;
  evening_open?: string | null;
  evening_close?: string | null;
}

/** The site's own labels for these are "Открыто", "Временно закрыто" and "Закрыто". */
const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  open: { status: 'open' },
  paused: { status: 'closed', basis: 'temporarily closed' },
  closed: { status: 'closed' },
};

const LIST = /"className":"content-wrapper","children":\["\$","\$L\w+",null,\{"items":/;

/** The codes mix Cyrillic letters into Latin ones that look the same ("К-1", "2В"). */
const CYRILLIC: Record<string, string> = { А: 'A', В: 'B', Е: 'E', К: 'K', Н: 'H', С: 'C', Т: 'T' };
const latin = (s: string) => s.replace(/[АВЕКНСТ]/g, (c) => CYRILLIC[c]).replace(/^([KT])-/, '$1');

function entries(raw: RawResponses, key: 'lifts' | 'trails'): Entry[] {
  if (!raw[key]) throw new Error(`krasnayapolyana: missing "${key}" response`);
  const start = LIST.exec(raw[key]);
  const list = start && (jsonAfter(raw[key], start[0]) as Entry[] | undefined);
  if (!list?.some((e) => e.operation_state in STATES)) throw new Error(`krasnayapolyana: no ${key} with a state in the data`);
  return list;
}

const time = (s: string | null | undefined) => s?.slice(0, 5);

function liftHours(e: Entry): Hours | undefined {
  const [opens, up, down] = [e.morning_open_winter, e.last_climb_up_winter, e.last_climb_down_winter].map(time);
  const closes = down ?? up;
  if (!opens || !closes || opens >= closes) return undefined;
  return { opens, closes, ...(up && up !== closes ? { last_ascent: up } : {}) };
}

function runHours(e: Entry): Hours | undefined {
  const [opens, closes, evening, night] = [e.morning_open, e.morning_close, e.evening_open, e.evening_close].map(time);
  if (!opens || !closes || opens >= closes) return undefined;
  if (!evening || !night || evening >= night) return { opens, closes };
  return { opens, closes: night, ...(evening > closes ? { note: `closed ${closes}–${evening}` } : {}) };
}

function item(kind: SourceItem['kind'], e: Entry): SourceItem {
  const text = e.translations[0];
  const code = latin(e.code ?? '').replace(/_.*/, '');
  const hours = kind === 'lift' ? liftHours(e) : runHours(e);
  return {
    kind,
    source_name: `${code} ${(kind === 'lift' ? text?.name : text?.title) ?? ''}`.trim(),
    // Two runs share the code 8B, so it can't be the id.
    source_id: latin(e.external_id),
    ...(STATES[e.operation_state] ?? { status: 'unknown' }),
    raw_status: e.operation_state,
    ...(hours ? { hours } : {}),
  };
}

const adapter: StatusAdapter = {
  parse: (raw) => [...entries(raw, 'lifts').map((e) => item('lift', e)), ...entries(raw, 'trails').map((e) => item('run', e))],

  /** Without K1, which carries people between the village and the mountain base until 23:00. */
  hours(raw) {
    const day = widest(entries(raw, 'lifts').filter((e) => latin(e.external_id) !== 'K1').map(liftHours));
    return day ? [day] : [];
  },

  sourceChangedAt: (raw) =>
    [...entries(raw, 'lifts'), ...entries(raw, 'trails')].map((e) => e.date_updated).filter((d) => d !== null).sort().at(-1),
};

export default adapter;
