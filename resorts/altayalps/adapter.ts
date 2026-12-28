// Altay Alps: https://alps.altay.kz/worktime/ shows a state for each of its four lifts, none for the runs:
//   <div>БКД-1</div><div><span class="kd_off">не работает</span></div>
// It doesn't say when it was last updated.
import { load } from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

const STATES: Record<string, ItemStatus> = { работает: 'open', 'не работает': 'closed' };

const adapter: StatusAdapter = {
  parse(raw, config) {
    const $ = load(raw.official ?? '');
    const lifts = $('.lift_fill .row')
      .toArray()
      .map((row): SourceItem => {
        const [name, state] = $(row)
          .children()
          .toArray()
          .map((cell) => $(cell).text().replace(/\s+/g, ' ').trim());
        return { kind: 'lift', source_name: name ?? '', status: STATES[(state ?? '').toLowerCase()] ?? 'unknown', raw_status: state };
      });
    if (!lifts.length || lifts.some((l) => !l.source_name)) throw new Error(`${config.id}: no lift states on the page`);
    return lifts;
  },
};

export default adapter;
