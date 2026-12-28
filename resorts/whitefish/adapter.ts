import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: the snow report. A section per lift (.wmr-lift-section) with its hours, its state as an icon's alt text and its
// runs, each with its own state. Runs can be open while their lift is closed (Flower Point's). The section "Terrain Parks"
// isn't a lift, only a list of parks.

const STATES: Record<string, ItemStatus> = { Open: 'open', Closed: 'closed' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('whitefish: missing "official" response');
    const $ = cheerio.load(raw.official);
    const lifts: SourceItem[] = [];
    const runs: SourceItem[] = [];
    for (const section of $('.wmr-lift-section').get()) {
      const sector = clean($(section).find('.wmr-accordion-header').text());
      if (sector !== 'Terrain Parks') {
        const state = $(section).find('.wmr-lift-status-img').attr('alt') ?? '';
        // "Hours (9:30am - 4pm)"
        const hours = parseTimeRange($(section).find('.wmr-lift-hours').text().replace(/(?<![\d:])(\d{1,2})(?=\s*[ap]m)/g, '$1:00'));
        lifts.push({ kind: 'lift', source_name: sector, status: STATES[state] ?? 'unknown', raw_status: state, ...(hours ? { hours } : {}) });
      }
      for (const row of $(section).find('.wmr-run-row').get()) {
        const state = $(row).find('.wmr-col-status img').attr('alt') ?? '';
        const status = STATES[state] ?? 'unknown';
        const groomed = status === 'open' && $(row).find('.wmr-col-groomed[aria-label="Groomed"]').length > 0;
        runs.push({
          kind: 'run',
          source_name: clean($(row).find('.wmr-run-name').text()),
          status,
          raw_status: state,
          sector,
          ...(groomed ? { basis: 'groomed' } : {}),
        });
      }
    }
    if (!lifts.length || !runs.length) throw new Error(`whitefish: parsed ${lifts.length} lifts and ${runs.length} runs; expected both > 0`);
    return [...lifts, ...runs];
  },

  /** The day's report starts "Monday, Dec. 28, 2026:" and "6:30 a.m. report:"; written by hand, so it may be missing. */
  sourceChangedAt(raw) {
    const text = clean(cheerio.load(raw.official ?? '')('.wmr_snow_story_text').text());
    const m = /^[A-Z][a-z]+day, ([A-Z][a-z]{2})[a-z]*\.? (\d{1,2}), (\d{4}):\s*(\d{1,2}):(\d{2}) ([ap])\.m\. report/.exec(text);
    const month = m ? 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(m[1]) / 3 + 1 : 0;
    if (!m || month < 1) return undefined;
    const pad = (n: number | string) => String(n).padStart(2, '0');
    return `${m[3]}-${pad(month)}-${pad(m[2])}T${pad((Number(m[4]) % 12) + (m[6] === 'p' ? 12 : 0))}:${m[5]}:00`;
  },
};

export default adapter;
