import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Sources: the lifts & grooming page, with each chair's state and its runs, and the printable snow report, which repeats
// the runs, adds a few the page leaves out and gives the state of the off-piste zones.
//
// Runs below the chairs are listed per stretch of the mountain ("Stoke Base to Revelation Lodge"), and a long run is in
// several of them with a state for each, so "<stretch>: <run>" is the source_id.
//
// "Marginal" isn't explained, but it's a warning sign rather than the closed one, and the page welcomes skiers onto the
// runs that have it, so it counts as open with the condition as the basis.

type Reading = { status: ItemStatus; basis?: string };

const STATES: Record<string, Reading> = {
  Open: { status: 'open' },
  Closed: { status: 'closed' },
  'Out of bounds': { status: 'closed', basis: 'out of bounds' },
  Marginal: { status: 'open', basis: 'marginal conditions' },
  'Groomed am': { status: 'open', basis: 'groomed this morning' },
  'Groomed pm': { status: 'open', basis: 'groomed last night' },
  Groomed: { status: 'open', basis: 'groomed' },
};

/** The page shows this run under its new name; the report still has the old one. */
const RENAMED: Record<string, string> = { 'Blow Down': 'Coursier Way' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const reading = (state: string) => ({ ...(STATES[state] ?? { status: 'unknown' as const }), raw_status: state });

function runs($: cheerio.CheerioAPI): SourceItem[] {
  return $('.lifts-runs__lift tr:has(.run-status)')
    .toArray()
    .map((tr) => {
      const sector = clean($(tr).closest('.lifts-runs__lift').find('h2').first().text());
      const shown = clean($(tr).find('td').eq(1).text());
      const name = RENAMED[shown] ?? shown;
      const half = clean($(tr).find('.status-ampm').text());
      const state = clean($(tr).find('.status-text').clone().find('.status-ampm').remove().end().text());
      return { kind: 'run' as const, source_id: `${sector}: ${name}`, source_name: name, ...reading(half ? `${state} ${half}` : state), sector };
    });
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('revelstoke: missing "official" response');
    const $ = cheerio.load(raw.official);
    const lifts = $('.lifts-runs__header:has(.lift-status)')
      .toArray()
      .map((h): SourceItem => ({ kind: 'lift', source_name: clean($(h).find('h2').text()), ...reading(clean($(h).find('.status-text').text())) }));
    const items = [...lifts, ...runs($)];
    for (const kind of ['run', 'lift']) {
      if (!items.some((i) => i.kind === kind)) throw new Error(`revelstoke: no ${kind}s on the page`);
    }

    const report = cheerio.load(raw.report ?? '');
    const listed = new Set(items.map((i) => i.source_id));
    items.push(...runs(report).filter((i) => !listed.has(i.source_id)).map((i) => ({ ...i, source_key: 'report' })));
    report('.condition__run').each((_, zone) => {
      const name = clean(report(zone).find('h3').text());
      items.push({ kind: 'run', source_name: name, ...reading(clean(report(zone).find('.status-text').text())), sector: 'Zones', source_key: 'report' });
    });
    return items;
  },

  /** "2026-12-25 08:18:38", above the lifts. */
  sourceChangedAt(raw) {
    const m = /lifts-runs__timestamp[^]{0,200}?(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})/.exec(raw.official ?? '');
    return m ? `${m[1]}T${m[2]}` : undefined;
  },
};

export default adapter;
