import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.ebenalp.ch/winter/winterkarte. The page's map is drawn from lists in inline scripts: `data_anlagen`
// (lifts), `data_pisten` (runs) and `data_informationen` (opening hours).

/** 4 has no sign on the map, unlike the other three, so it says nothing about the run. */
const STATES: Record<number, ItemStatus> = { 1: 'closed', 2: 'closed', 3: 'open' };

interface Lift { name: string; status: number | string }
interface Run { map_nummer: number | string; status: number | string; name: { value: string } }
interface Info { opentimes?: string; description_translated?: { value?: string } }

function list<T>(raw: RawResponses, name: string): T[] {
  if (!raw.official) throw new Error('ebenalp: missing "official" response');
  const m = new RegExp(`${name}\\s*=\\s*(\\[\\s*\\{.*?\\])\\s*;?\\s*</script>`, 's').exec(raw.official);
  if (!m) throw new Error(`ebenalp: no ${name} on the page`);
  return JSON.parse(m[1].replace(/,\s*\]$/, ']')) as T[];
}

const adapter: StatusAdapter = {
  parse(raw) {
    const lifts = list<Lift>(raw, 'data_anlagen');
    const runs = list<Run>(raw, 'data_pisten');
    // "Luftseilbahn 08:45-16:45, Skilifte 09:00-16:15."
    const text = list<Info>(raw, 'data_informationen')[0].description_translated?.value ?? '';
    const tHours = parseTimeRange(/Skilifte ([^,<]*)/.exec(text)?.[1]);
    const state = (status: number | string) => ({ status: STATES[Number(status)] ?? 'unknown', raw_status: String(status) });
    return [
      ...lifts.map((l): SourceItem => ({ kind: 'lift', source_name: l.name.trim(), ...state(l.status), ...(tHours && l.name.startsWith('Skilift') ? { hours: tHours } : {}) })),
      ...runs.map((r): SourceItem => ({ kind: 'run', source_id: String(r.map_nummer), source_name: r.name.value.trim(), ...state(r.status) })),
    ];
  },

  hours(raw) {
    const h = parseTimeRange(list<Info>(raw, 'data_informationen')[0].opentimes);
    return h ? [h] : [];
  },
};

export default adapter;
