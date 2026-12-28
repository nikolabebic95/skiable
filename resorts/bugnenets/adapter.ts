import * as cheerio from 'cheerio';
import { snowReportTime } from '../_shared/myswitzerland.ts';
import type { StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the "Etat des installations" page of https://www.chasseral-snow.ch/. Lifts only: nobody publishes the runs one by one. The page
// has no date, so the tourism board's report supplies it.

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('bugnenets: missing "official" response');
    const $ = cheerio.load(raw.official);
    const items = $('.cms-installation').map((_, el) => {
      const state = $(el).find('span').text().trim();
      return { kind: 'lift' as const, source_name: $(el).find('strong').text().trim(), status: state === 'Ouvert' ? 'open' as const : state === 'Fermé' ? 'closed' as const : 'unknown' as const, raw_status: state };
    }).get();
    if (!items.length) throw new Error('bugnenets: no lifts on the page');
    return items;
  },

  sourceChangedAt: (raw) => snowReportTime(raw.report),
};

export default adapter;