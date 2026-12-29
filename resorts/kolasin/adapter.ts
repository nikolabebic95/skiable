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
//
// Second, optional source: Kolašin 1450, the separately operated area on the same mountain. Its site
// (kolasin1450.com/liftovi.php) reads https://admin.kolasin1450.com/wp-json/ski_data/liftovi:
//   [{"id":"0","k7":"0","k8":"0","vilina_voda":"0","cupovi":"0","carev_do":"0","jezerine":"0","kljuc":"0",...}]
// "1" = running. It is undated and has no run flags, so 1450's runs are closed while all its lifts are closed and
// unknown otherwise. k7/k8 are Kolašin 1600's lifts, already reported above. Its OSM runs reuse the numbers 1..5, so
// they are matched by hand in matching.yaml under "run:1450-<number>". When this feed is missing or unreadable,
// Kolašin 1450 keeps its last good status rather than failing Kolašin 1600.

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

const SECTOR_1450 = 'Kolašin 1450';
const SOURCE_1450 = 'lifts1450';
const LIFTS_1450: [key: string, name: string][] = [
  ['vilina_voda', 'Vilina voda'],
  ['cupovi', 'Ćupovi'],
  ['carev_do', 'Carev Do'],
  ['jezerine', 'Jezerine'],
  ['kljuc', 'Ključ'],
  ['baby_lift', 'Baby lift'],
];
/** Run numbers on Kolašin 1450's OpenStreetMap ways; "other" covers its unnumbered ways. */
const RUNS_1450 = ['1', '2', '3', '3a', '3b', '4', '5', '5c', 'other'];

function parse1450(json: string | undefined, failed?: (sourceKey: string, why: string) => void): SourceItem[] {
  if (!json) return [];
  const unreadable = (): SourceItem[] => (failed?.(SOURCE_1450, 'kolasin: unrecognised Kolašin 1450 response'), []);
  let row: Record<string, unknown> | undefined;
  try {
    row = (JSON.parse(json) as Record<string, unknown>[])[0];
  } catch {
    return unreadable();
  }
  if (!row || typeof row !== 'object' || !LIFTS_1450.some(([k]) => k in row!)) return unreadable();

  const lifts: SourceItem[] = LIFTS_1450.map(([k, name]) => ({
    kind: 'lift',
    source_name: name,
    status: row![k] === '1' ? 'open' : row![k] === '0' ? 'closed' : 'unknown',
    raw_status: String(row![k]),
    sector: SECTOR_1450,
    source_key: SOURCE_1450,
  }));
  const allClosed = lifts.every((l) => l.status === 'closed');
  const runs: SourceItem[] = RUNS_1450.map((n) => ({
    kind: 'run',
    source_name: n === 'other' ? 'Unnumbered runs' : `Run ${n}`,
    source_id: `1450-${n}`,
    status: allClosed ? 'closed' : 'unknown',
    sector: SECTOR_1450,
    source_key: SOURCE_1450,
    basis: allClosed ? 'no run status published; closed because all Kolašin 1450 lifts are closed' : 'no run status published by Kolašin 1450',
  }));
  return [...lifts, ...runs];
}

const MONTHS = ['januar', 'februar', 'mart', 'april', 'maj', 'jun', 'jul', 'avgust', 'septembar', 'oktobar', 'novembar', 'decembar'];

const adapter: StatusAdapter = {
  // The footer: "Posljednje ažuriranje: danas, 08:19", or "1. decembar 2026., 19:17" when the report is from another day.
  sourceChangedAt(raw) {
    const html = raw.skiinfo ?? '';
    const updated = /Posljednje ažuriranje(?:<!-- -->|[:\s])*([^<]+)</.exec(html)?.[1] ?? '';
    const time = /, (\d{2}:\d{2})$/.exec(updated)?.[1];
    const today = /type="date" max="(\d{4}-\d{2}-\d{2})"/.exec(html)?.[1];
    if (updated.startsWith('danas')) return time && today && `${today}T${time}`;
    const [, day, month, year] = /^(\d+)\. (\S+) (\d{4})/.exec(updated) ?? [];
    const m = MONTHS.indexOf(month) + 1;
    return time && m ? `${year}-${String(m).padStart(2, '0')}-${day.padStart(2, '0')}T${time}` : undefined;
  },
  undatedPart: 'Kolašin 1450',
  hours(raw) {
    // "Radno vrijeme 09:00 – 16:00" in the status tile; the contact block's "Radno vrijeme (administracija)" is office hours.
    const m = /Radno vrijeme(?!\s*\(administracija)(?:<!-- -->|\s)*(\d{1,2}[:.]\d{2}\s*[–—-]\s*\d{1,2}[:.]\d{2})/.exec(raw.skiinfo ?? '');
    const h = parseTimeRange(m?.[1]);
    return h ? [h] : [];
  },
  parse(raw, _config, failed) {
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
    return [...items, ...parse1450(raw[SOURCE_1450], failed)];
  },
};

export default adapter;
