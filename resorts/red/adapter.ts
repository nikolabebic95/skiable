import type { Hours, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

interface Entry {
  id: string;
  name: string;
  status: string;
  updated_at?: string;
}
interface Lift extends Entry {
  operatingHours?: { open?: string; close?: string };
  runs: { run: Entry & { zone?: string } }[];
}
interface Report {
  lifts: Lift[];
  park?: { name: string; status: string };
}

/** The states as the report page reads them, except that it shows any it doesn't know as closed. */
function state(status = ''): Pick<SourceItem, 'status' | 'basis' | 'raw_status'> {
  const s = status.toUpperCase();
  let read: { status: ItemStatus; basis?: string } = { status: 'unknown' };
  if (s === 'OPEN' || s === 'OPERATING') read = { status: 'open' };
  else if (/HOLD|STANDBY|DELAY|WIND/.test(s)) read = { status: 'closed', basis: 'on hold' };
  else if (s === 'CLOSED') read = { status: 'closed' };
  return { ...read, raw_status: status };
}

function hoursOf({ operatingHours: h }: Lift): Hours | undefined {
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  return h?.open && h.close && time.test(h.open) && time.test(h.close) && h.open < h.close ? { opens: h.open, closes: h.close } : undefined;
}

/** The report lists a run under every lift that serves it. */
function read(raw: RawResponses) {
  if (!raw.official) throw new Error('red: missing "official" response');
  const { lifts = [], park } = JSON.parse(raw.official) as Report;
  const runs = [...new Map(lifts.flatMap((l) => l.runs ?? []).map(({ run }) => [run.id, run])).values()];
  if (!lifts.length || !runs.length) throw new Error(`red: ${lifts.length} lifts and ${runs.length} runs in the report`);
  return { lifts, runs, park };
}

export default {
  parse(raw) {
    const { lifts, runs, park } = read(raw);
    return [
      ...runs.map((r): SourceItem => ({ kind: 'run', source_name: r.name.trim(), ...state(r.status), ...(r.zone ? { sector: r.zone } : {}) })),
      ...(park ? [{ kind: 'run', source_name: park.name, ...state(park.status) } as SourceItem] : []),
      ...lifts.map((l): SourceItem => {
        const hours = hoursOf(l);
        // "Kirkup Cat (opens Jan 15)": the note goes away once it runs, and the name has to stay the same for matching.
        return { kind: 'lift', source_name: l.name.replace(/\s*\(opens [^)]*\)/i, '').trim(), ...state(l.status), ...(hours ? { hours } : {}) };
      }),
    ];
  },

  sourceChangedAt(raw) {
    const { lifts, runs } = read(raw);
    return [...lifts, ...runs].flatMap((e) => e.updated_at ?? []).sort().at(-1);
  },
} satisfies StatusAdapter;
