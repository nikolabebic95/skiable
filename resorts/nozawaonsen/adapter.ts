import { load } from 'cheerio';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';
import { inRecentYear } from '../_shared/yearless.ts';

// Source: https://nozawaski.com/winter/course/ (Japanese; the English page has no states). Lifts are pictures on a map
// (#gerande), whose file name ends in _on (運行中) or _off (運休中・営業期間外). Runs are a table (#now_course) with a
// symbol. Each part has its own update time without a year, and staff change both by hand. Old rows are left in HTML
// comments. Lift hours are only in a free-text notice, so they aren't read.

const RUN_STATES: Record<string, State> = {
  '〇': { status: 'open' },
  '△': { status: 'open', basis: 'partly open' },
  '×': { status: 'closed' },
};

function page(raw: RawResponses) {
  if (!raw.official) throw new Error('nozawaonsen: missing "official" response');
  return load(raw.official);
}

/** "更新日時：12/28 16:02" */
function changedAt($: ReturnType<typeof load>, section: string): string | undefined {
  const m = /(\d{1,2})\/(\d{1,2}) (\d{1,2}):(\d{2})/.exec(clean($(`${section} .sub-ttl`).first().text()));
  return m ? inRecentYear(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])) : undefined;
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const $ = page(raw);
    const lifts = $('#gerande .layer_lift')
      .toArray()
      .map((el): SourceItem => {
        const img = $(el).find('img');
        const state = /_(on|off)\.\w+$/.exec(img.attr('src') ?? '')?.[1];
        return {
          kind: 'lift',
          source_id: clean($(el).find('.tip').text()),
          source_name: clean(img.attr('alt')),
          status: state === 'on' ? 'open' : state === 'off' ? 'closed' : 'unknown',
          raw_status: state ?? clean(img.attr('src')?.split('/').at(-1)),
        };
      });
    const runs = $('#now_course tbody tr')
      .toArray()
      .map((el): SourceItem => {
        const [number, name, symbol] = $(el).children('td').toArray().map((td) => clean($(td).text()));
        return {
          kind: 'run',
          ...(number ? { source_id: number } : {}),
          source_name: name ?? '',
          // Three different characters are in use for the circle.
          ...(RUN_STATES[(symbol ?? '').replace(/[◯○]/, '〇')] ?? { status: 'unknown' }),
          raw_status: symbol ?? '',
        };
      });
    return [
      ...onlyFromToday(withStates(lifts, 'nozawaonsen: lifts'), changedAt($, '#gerande')?.slice(0, 10), today),
      ...onlyFromToday(withStates(runs, 'nozawaonsen: runs'), changedAt($, '#now_course')?.slice(0, 10), today),
    ];
  },

  // The later of the two: on a day without changes to the runs only the lifts are updated.
  sourceChangedAt(raw) {
    const $ = page(raw);
    return [changedAt($, '#gerande'), changedAt($, '#now_course')].filter((t) => t !== undefined).sort().at(-1);
  },
};

export default adapter;
