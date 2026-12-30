import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://ski-rp.com/wp-json/ravna-planina/v1/conditions, the daily report behind the Ski info page:
//   { updated_at, stale, slopes: [{ name: "1 · Stjenčica", status, status_label }], services: [same shape] }
// Status mapping: "open" / "closed" as they are, anything else -> unknown.
//
// Services mix lifts with a restaurant, night skiing and so on; only the lifts are used. "Gondola" is the gondola for
// skiers. "Gondola Panoramska vožnja" (sightseeing rides) is separate and can be open while the gondola is closed.
// "Ski vrtić" is the beginners' area with the baby lift.
//
// Okuke and Njivice are each reported in two halves, A and B. Nothing published says which part of the mountain is
// which, so each pair is one item: open when either half is, unknown when they disagree otherwise.

interface Entry { name: string; status: string; status_label?: string }
interface Report { updated_at?: string; stale?: boolean; slopes?: Entry[]; services?: Entry[] }

const LIFTS = ['Gondola', 'Ski lift', 'Ski vrtić'];

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const mapStatus = (s: string): ItemStatus => (s === 'open' || s === 'closed' ? s : 'unknown');

function readReport(raw: Record<string, string>): Report {
  if (!raw.conditions) throw new Error('ravnaplanina: missing raw response "conditions"');
  return JSON.parse(raw.conditions) as Report;
}

const adapter: StatusAdapter = {
  parse(raw) {
    const report = readReport(raw);
    if (report.stale) throw new Error(`ravnaplanina: the source marks its report as out of date (${report.updated_at})`);

    const lifts: SourceItem[] = (report.services ?? [])
      .filter((s) => LIFTS.includes(clean(s.name)))
      .map((s) => ({ kind: 'lift', source_name: clean(s.name), status: mapStatus(s.status), raw_status: s.status_label ?? s.status }));

    const runs = new Map<string, SourceItem>();
    for (const s of report.slopes ?? []) {
      const name = clean(s.name).replace(/^\d+\s*·\s*/, '').replace(/^Ski staza\s+/, '');
      const half = /^(.+) ([AB])$/.exec(name);
      const key = half ? `${half[1]} A + B` : name;
      const status = mapStatus(s.status);
      const raw_status = half ? `${half[2]}: ${s.status_label ?? s.status}` : (s.status_label ?? s.status);
      const other = runs.get(key);
      if (!other) runs.set(key, { kind: 'run', source_name: key, status, raw_status });
      else {
        if (other.status !== status) other.status = other.status === 'open' || status === 'open' ? 'open' : 'unknown';
        other.raw_status += `, ${raw_status}`;
      }
    }

    if (!lifts.length || !runs.size) {
      throw new Error(`ravnaplanina: unrecognised report (${lifts.length} lifts, ${runs.size} runs)`);
    }
    return [...lifts, ...runs.values()];
  },
  sourceChangedAt: (raw) => readReport(raw).updated_at,
};

export default adapter;
