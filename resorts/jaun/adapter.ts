import * as cheerio from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { inRecentYear } from '../_shared/yearless.ts';

// Source: https://www.jaun-bergbahnen.ch/live-info/. Each row has a state for today ("jetzt:<list>/<name>") and one for tomorrow
// ("morgen:..."); list 1 is the lifts, list 2 the pistes. The gondola has a row for skiers and one for walkers.

const STATES: Record<string, SourceItem['status']> = { Offen: 'open', Geschlossen: 'closed' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function load(raw: RawResponses) {
  if (!raw.official) throw new Error('jaun: missing "official" response');
  return cheerio.load(raw.official);
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = load(raw);
    const read = (list: number, kind: SourceItem['kind']) => $(`[data-jgb-wert^="jetzt:${list}/"]`).map((_, el): SourceItem => {
      const state = clean($(el).text());
      const label = clean($(el).closest('.e-con').find('.elementor-heading-title, .elementor-icon-list-text').first().text());
      // "1 Pilarda, 6.4 km"; number 1 is used twice, so it can't be an id.
      const name = kind === 'run' ? label.replace(/^\d+ /, '').replace(/, [\d.]+ km$/, '') : label;
      return { kind, source_name: name, status: STATES[state] ?? 'unknown', raw_status: state };
    }).get();
    const items = [...read(1, 'lift').filter((lift) => lift.source_name !== 'Gastlosenexpress – Fussgänger'), ...read(2, 'run')];
    for (const kind of ['lift', 'run'] as const) {
      if (!items.some((i) => i.kind === kind && i.source_name)) throw new Error(`jaun: no ${kind}s on the page`);
    }
    return items;
  },

  /** "Betriebszeiten: 09:00–16:15" */
  hours(raw) {
    const hours = parseTimeRange(load(raw)('[data-jgb-wert="zeiten"]').first().text());
    return hours ? [hours] : [];
  },

  /** "Letzte Änderung: Mo 28.12., 04:04" */
  sourceChangedAt(raw) {
    const m = /(\d{1,2})\.(\d{1,2})\., (\d{2}):(\d{2})/.exec(load(raw)('[data-jgb-wert="stand"]').first().text());
    return m ? inRecentYear(Number(m[2]), Number(m[1]), Number(m[3]), Number(m[4])) : undefined;
  },
};

export default adapter;