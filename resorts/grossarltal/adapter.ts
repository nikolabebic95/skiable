import * as cheerio from 'cheerio';
import type { AnyNode } from 'domhandler';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: "Aktueller Lift- & Pistenstatus" on grossarltal.info, which has Großarl and Dorfgastein: a .mco-lift-state and
// a .mco-pist-state list for each. In a list the cells follow each other without a row around them:
//   state (<i class="icon-ski-open|close">), name, hours, height for a lift (the name cell has the type, "icon-ski-chairlift6")
//   state, name with the number in brackets ("Familien (3b)"), difficulty, length, height for a run
// Entries without a difficulty (funslope, snowpark, WISBI) aren't runs.

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.status) throw new Error('grossarltal: missing "status" response');
    const $ = cheerio.load(raw.status);
    const rows = (list: string) =>
      $(list).find('[class*="_state"]').has('i').toArray().map((el: AnyNode) => {
        const icon = $(el).find('i').attr('class') ?? '';
        const status: ItemStatus = /icon-ski-open/.test(icon) ? 'open' : /icon-ski-close/.test(icon) ? 'closed' : 'unknown';
        const [name, second] = $(el).nextAll().slice(0, 2).toArray();
        return { status, raw_status: clean($(el).text()), name: clean($(name).text()), second: clean($(second).text()), icon: /icon-ski-(\S+)/.exec($(name).find('i').attr('class') ?? '')?.[1] };
      });

    // The type is part of a lift's id because two lifts are called Kreuzkogel.
    const lifts = rows('.mco-lift-state').map(({ status, raw_status, name, second, icon }): SourceItem => {
      const hours = status === 'open' ? parseTimeRange(second) : undefined;
      return { kind: 'lift', source_id: `${icon} ${name}`, source_name: name, status, raw_status, ...(hours ? { hours } : {}) };
    });
    const runs = rows('.mco-pist-state').filter((r) => r.second).map(({ status, raw_status, name }): SourceItem => {
      const [, source_name, number] = /^(.*?)(?: \((D?\d+[a-z]?)\))?$/.exec(name)!;
      // The page numbers both Kristall and Brandlalm D7a; on the piste map Brandlalm is D7b.
      const source_id = number === 'D7a' && /Brandlalm/.test(name) ? 'D7b' : number;
      return { kind: 'run', source_name, status, raw_status, ...(source_id ? { source_id } : {}) };
    });
    if (!lifts.length || !runs.length) throw new Error('grossarltal: no lifts or no runs found; page changed?');
    return [...lifts, ...runs];
  },

  // Each list says when it was last changed: "Zuletzt aktualisiert am 25.12.2026, 16:45 Uhr".
  sourceChangedAt(raw) {
    const times = [...(raw.status ?? '').matchAll(/Zuletzt aktualisiert am (\d\d)\.(\d\d)\.(\d{4}), (\d\d:\d\d)/g)];
    return times.map(([, d, m, y, time]) => `${y}-${m}-${d}T${time}:00`).sort().at(-1);
  },
};

export default adapter;
