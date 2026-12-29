import * as cheerio from 'cheerio';
import type { StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://naxmontnoble.ch/, the "Installations" table. Lifts only: the runs are in a PDF with a new address every day.

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('montnoble: missing "official" response');
    const $ = cheerio.load(raw.official);
    const heading = $('h3').filter((_, h) => $(h).text().trim() === 'Installations');
    const items = heading.closest('.col-md-6').find('table tr').map((_, tr) => {
      const [name, state] = $(tr).find('td').map((_, td) => $(td).text().trim()).get().filter(Boolean);
      return { kind: 'lift' as const, source_name: name, status: state === 'Ouvert' ? 'open' as const : state === 'Fermé' ? 'closed' as const : 'unknown' as const, raw_status: state };
    }).get();
    if (!items.length) throw new Error('montnoble: no lifts on the page');
    return items;
  },

  /** The page has no time, but it links the day's piste report, named by its date: ".../28.12.2026.pdf". */
  sourceChangedAt(raw) {
    const m = /\/(\d{2})\.(\d{2})\.(\d{4})\.pdf"/.exec(raw.official);
    return m ? `${m[3]}-${m[2]}-${m[1]}T00:00:00` : undefined;
  },
};

export default adapter;