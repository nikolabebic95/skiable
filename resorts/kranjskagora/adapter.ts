import * as cheerio from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: "Lifts and slopes status" on ski-kranjska-gora.com. A lift's icon spins (fa-spin) while it runs:
//   fa-circle-notch fa-spin -> open, fa-circle-notch alone -> closed, any other icon -> unknown
// Slopes are only given as a total ("12/18 open slopes"), never by name, so runs get no status.

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.status) throw new Error('kranjskagora: missing "status" response');
    const $ = cheerio.load(raw.status);
    const operating = $('h3').filter((_, el) => /^operating time/i.test($(el).text().trim())).first().next().text();
    const hours = parseTimeRange(operating);
    const items = $('.lifts-wrap .lift-names .lift').toArray().map((el): SourceItem => {
      const icon = $(el).find('i').attr('class') ?? '';
      const running = /\bfa-spin\b/.test(icon);
      return {
        kind: 'lift',
        source_name: $(el).text().replace(/\s+/g, ' ').trim(),
        status: !/\bfa-circle-notch\b/.test(icon) ? 'unknown' : running ? 'open' : 'closed',
        raw_status: running ? 'spinning' : 'still',
        ...(running && hours ? { hours } : {}),
      };
    });
    if (!items.length) throw new Error('kranjskagora: no lifts found; page changed?');
    return items;
  },
};

export default adapter;
