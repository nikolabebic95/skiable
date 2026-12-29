import * as cheerio from 'cheerio';
import type { Hours, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTime } from '../../scripts/lib/hours.ts';

// Source: https://www.livigno.eu/impianti-di-risalita ("Infolive Impianti", Italian, HubSpot, UTF-8).
// Each lift is a div.accordion-item in #facilities-accordions: the header has the name in <h3> ("FEDERIA" followed
// by "(Aperto)" in a span) and the type ("Seggiovia", "Cabinovia", "Skilift"); the body has p.specs rows
// "<strong>Label:</strong> value", among them "Numero impianto" (the official lift number, which OSM has as ref),
// "Orario di apertura" / "Orario di chiusura" and "Stato attuale" / "Stato stagionale".
// Only lifts are published; there is no per-run status.
//
// Status mapping ("Stato attuale", kept as raw_status):
//   Aperto -> open
//   Chiuso, Chiuso temporaneamente, ... (anything starting with "Chiuso") -> closed
//   anything else -> unknown
// A lift whose "Stato stagionale" is Chiuso (out of season) is closed whatever its current status says.
//
// Runs: no source publishes slope status, but https://www.skipasslivigno.com/en/lifts-and-slopes/ has the official
// table of which lift serves which slope (<table> rows: lift n. | name of lift | name of slope | difficulty, one row
// per lift-slope pair). A slope is open when any of its lifts is open, closed when all of them are closed, otherwise
// unknown; `basis` says so in the app. A slope closed for grooming or snow while its lift runs still shows as open.

function clean(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function mapStatus(current: string, seasonal: string): ItemStatus {
  if (/^chius/i.test(seasonal)) return 'closed';
  if (/^aperto$/i.test(current)) return 'open';
  if (/^chius/i.test(current)) return 'closed';
  return 'unknown';
}

function parseSlopes(html: string, lifts: SourceItem[]): SourceItem[] {
  const $ = cheerio.load(html);
  const liftStatus = new Map(lifts.map((l) => [l.source_id?.toLowerCase(), l.status]));
  const slopes = new Map<string, { name: string; lifts: string[] }>();

  for (const tr of $('table tbody tr').toArray()) {
    const cells = $(tr).find('td').toArray().map((td) => clean($(td).text()));
    const [liftNo, , name] = cells;
    if (!liftNo || !name) continue;
    const key = name.toLowerCase();
    const slope = slopes.get(key) ?? { name, lifts: [] };
    if (!slope.lifts.includes(liftNo)) slope.lifts.push(liftNo);
    slopes.set(key, slope);
  }
  if (slopes.size === 0) throw new Error('livigno: unrecognised slopes page (parsed 0 slopes)');

  return [...slopes.values()].map(({ name, lifts: nos }) => {
    const states = nos.map((no) => liftStatus.get(no.toLowerCase()) ?? 'unknown');
    const status: ItemStatus = states.includes('open') ? 'open' : states.every((s) => s === 'closed') ? 'closed' : 'unknown';
    const label = nos.length === 1 ? `lift ${nos[0]}` : `lifts ${nos.join(', ')}`;
    return { kind: 'run', source_name: name, status, raw_status: `served by ${label}`, basis: `from its ${label}`, source_key: 'slopes' };
  });
}

const adapter: StatusAdapter = {
  parse(raw) {
    const html = raw.lifts;
    if (!html) throw new Error('livigno: missing raw response "lifts"');
    const $ = cheerio.load(html);
    const out: SourceItem[] = [];

    for (const el of $('#facilities-accordions .accordion-item').toArray()) {
      const $el = $(el);
      const h3 = $el.find('.accordion-header h3').first().clone();
      h3.find('span').remove(); // "(Aperto)"
      const name = clean(h3.text());
      if (!name) continue;

      const specs = new Map<string, string>();
      $el.find('p.specs').each((_, p) => {
        const label = clean($(p).find('strong').first().text()).replace(/:$/, '').toLowerCase();
        const value = clean($(p).clone().children('strong').remove().end().text());
        if (label) specs.set(label, value);
      });

      const current = specs.get('stato attuale') ?? '';
      const opens = parseTime(specs.get('orario di apertura'));
      const closes = parseTime(specs.get('orario di chiusura'));
      const hours: Hours | undefined = opens && closes && opens < closes ? { opens, closes } : undefined;
      const id = specs.get('numero impianto');

      out.push({
        kind: 'lift',
        source_name: name,
        ...(id ? { source_id: id } : {}),
        status: mapStatus(current, specs.get('stato stagionale') ?? ''),
        raw_status: current,
        ...(hours ? { hours } : {}),
      });
    }

    if (out.length === 0) throw new Error('livigno: unrecognised page structure (parsed 0 lifts)');
    if (raw.slopes) out.push(...parseSlopes(raw.slopes, out));
    return out;
  },
};

export default adapter;
