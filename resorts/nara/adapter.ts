import * as cheerio from 'cheerio';
import { snowReportLifts, snowReportTime } from '../_shared/myswitzerland.ts';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Sources: the lifts from the tourism board's report, which the resort updates daily; the runs from
// https://nara.ch/aperture-impianti/, the only place that has them one by one. That page has lifts too, but it's edited by hand and
// was a day behind the report on 2026-12-28.

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const adapter: StatusAdapter = {
  parse(raw) {
    for (const key of ['official', 'report']) if (!raw[key]) throw new Error(`nara: missing "${key}" response`);
    const lifts = snowReportLifts(raw.report);
    const $ = cheerio.load(raw.official);
    const runs = $('#piste li').map((_, li): SourceItem => {
      const content = $(li).find('.fusion-li-item-content');
      const state = clean(content.find('.apertura').text());
      return {
        kind: 'run',
        source_id: clean($(li).find('.icon-wrapper').text()),
        source_name: clean(content.contents().not('.apertura').text()),
        status: /^APERT[AO]$/.test(state) ? 'open' : /^CHIUS[AO]$/.test(state) ? 'closed' : 'unknown',
        raw_status: state,
      };
    }).get().filter((run) => run.source_name !== 'Pista slitte');
    if (!lifts.length) throw new Error('nara: no lifts in the "report" response');
    if (!runs.length) throw new Error('nara: no runs in the "official" response');
    return [...lifts, ...runs];
  },

  sourceChangedAt: (raw) => snowReportTime(raw.report),
  undatedPart: 'the runs',
};

export default adapter;