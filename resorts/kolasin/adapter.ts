import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: https://skijalista.me/ski-info, the official Kolašin 1600 page of the operator "Skijališta Crne Gore".
// It is a Next.js page; its React Server Components payload (self.__next_f.push([1, "<chunk>"]) scripts) contains
//   "lifts":[{"id":"K8","name":"K8 Troglava","type":"Šestosjedna žičara",...,"trails":[{"id":"1","name":"Jagančar",
//   "difficulty":"plava",...,"open":false},...],"open":false},...]
// Each lift lists the runs it serves, so runs repeat across lifts; they are de-duplicated by number. Run ids are
// the official piste numbers ("1".."17", "T" = beginners' area), which OSM carries as the run names.
//
// When nothing has been entered for the current day yet, the page shows the last entered day's status with the
// banner "Podaci za danas još nisu uneseni, prikazano je stanje zabilježeno <date>." That date becomes the basis.
//
// Hours: the status tile's "Radno vrijeme 09:00 – 16:00" (resort-wide).

interface Trail {
  id: string;
  name: string;
  open?: boolean;
}
interface Lift {
  id: string;
  name: string;
  type?: string;
  open?: boolean;
  trails?: Trail[];
}

function mapStatus(open: unknown): ItemStatus {
  if (open === true) return 'open';
  if (open === false) return 'closed';
  return 'unknown';
}

function rscPayload(html: string): string {
  const chunks: string[] = [];
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) chunks.push(JSON.parse(m[1]) as string);
  return chunks.join('');
}

/** The JSON array that starts at `start` (an "["), found by bracket matching outside strings. */
function sliceArray(s: string, start: number): string {
  let depth = 0;
  let inString = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inString) {
      if (c === '\\') i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') {
      if (--depth === 0) return s.slice(start, i + 1);
    }
  }
  throw new Error('kolasin: unterminated "lifts" array');
}

function parseLifts(html: string): Lift[] {
  const payload = rscPayload(html);
  const key = '"lifts":[';
  const at = payload.indexOf(key);
  if (at < 0) throw new Error('kolasin: "lifts" data not found in page payload');
  const lifts = JSON.parse(sliceArray(payload, at + key.length - 1)) as Lift[];
  if (!Array.isArray(lifts)) throw new Error('kolasin: "lifts" is not an array');
  return lifts;
}

const adapter: StatusAdapter = {
  hours(raw) {
    // "Radno vrijeme 09:00 – 16:00" in the status tile; the contact block's "Radno vrijeme (administracija)" is office hours.
    const m = /Radno vrijeme(?!\s*\(administracija)(?:<!-- -->|\s)*(\d{1,2}[:.]\d{2}\s*[–—-]\s*\d{1,2}[:.]\d{2})/.exec(raw.skiinfo ?? '');
    const h = parseTimeRange(m?.[1]);
    return h ? [h] : [];
  },
  parse(raw) {
    const html = raw.skiinfo;
    if (!html) throw new Error('kolasin: missing raw response "skiinfo"');
    const lifts = parseLifts(html);

    const staleDate = /prikazano je stanje zabilježeno ([^<"]+?)\.?\s*(?:<|")/.exec(html)?.[1];
    const basis = staleDate ? `no report for today yet; last official report ${staleDate}` : undefined;
    const withBasis = (item: SourceItem): SourceItem => (basis ? { ...item, basis } : item);

    const items: SourceItem[] = [];
    const runs = new Map<string, SourceItem>();
    for (const lift of lifts) {
      if (!lift?.name) continue;
      const item: SourceItem = { kind: 'lift', source_name: lift.name, status: mapStatus(lift.open), raw_status: String(lift.open) };
      // "K8 Troglava" -> "K8" (OSM names the lifts "K7"/"K8"); the carpet "Pokretna traka" ("PT") has no number.
      if (/^[a-z]\d+$/i.test(lift.id)) item.source_id = lift.id;
      items.push(withBasis(item));
      for (const t of lift.trails ?? []) {
        if (!t?.id) continue;
        const seen = runs.get(t.id);
        if (seen) {
          // A run served by several lifts is listed under each; open under any of them means open.
          if (t.open === true) Object.assign(seen, { status: 'open', raw_status: 'true' });
          continue;
        }
        const name = t.name || `Staza ${t.id}`;
        runs.set(t.id, withBasis({ kind: 'run', source_name: name, source_id: t.id, status: mapStatus(t.open), raw_status: String(t.open) }));
      }
    }
    items.push(...runs.values());

    if (items.length === runs.size || runs.size === 0) {
      throw new Error(`kolasin: unrecognised page structure (parsed ${items.length - runs.size} lifts, ${runs.size} runs)`);
    }
    return items;
  },
};

export default adapter;
