import { load } from 'cheerio';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: "Våra öppna pister" on the resort's website: all runs and lifts, with the closed ones greyed out
// ("box-disable"). It has no date. The cross-country tracks after them are left out.

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = load(raw.pister);
    const items = $('.pistinfo-box.pister, .pistinfo-box.lifts').get().map((box): SourceItem => {
      const label = $(box).text().replace(/\s+/g, ' ').trim();
      const status = $(box).hasClass('box-disable') ? 'closed' : 'open';
      if ($(box).hasClass('pister')) return { kind: 'run', source_name: label, status };
      // "C. Solbergsliften. 4-stollift"
      const lift = /^([A-Z])\. (.+?)(?:[.,] [^.,]+)?$/.exec(label);
      return { kind: 'lift', source_name: lift?.[2] ?? label, source_id: lift?.[1], status };
    });
    for (const kind of ['run', 'lift']) if (!items.some((i) => i.kind === kind)) throw new Error(`safsen: no ${kind}s on the page`);
    return items;
  },
};

export default adapter;
