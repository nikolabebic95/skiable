import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// <report updated="…"><facilities><areas><area name="Front Side">
//   <lifts><lift id="205" name="Grizzly Gondola" status="Open" realtime="Closed"/></lifts>
//   <trails><trail id="1" name="Men's Downhill" status="Open"/></trails>
// The status page shows `status`; `realtime` says Closed for every lift and run. The parks under <parks> say Closed
// while the report's text says they are open, so they are left out.
const STATES: Record<string, ItemStatus> = { open: 'open', closed: 'closed' };

function load(raw: RawResponses) {
  if (!raw.official) throw new Error('lakelouise: missing "official" response');
  return cheerio.load(raw.official, { xmlMode: true });
}

export default {
  parse(raw) {
    const $ = load(raw);
    const items: SourceItem[] = [];
    // A lift that serves two areas can be listed in both.
    const seen = new Set<string>();
    const add = (kind: ItemKind, sector: string, el: Parameters<typeof $>[0]) => {
      const { id, name, status = '' } = $(el).attr() ?? {};
      if (!name || seen.has(`${kind}:${id}`)) return;
      seen.add(`${kind}:${id}`);
      items.push({ kind, source_name: name.trim(), sector, status: STATES[status.toLowerCase()] ?? 'unknown', raw_status: status });
    };
    $('facilities > areas > area').each((_, area) => {
      const sector = $(area).attr('name') ?? '';
      $(area).find('trails > trail').each((_, t) => add('run', sector, t));
      $(area).find('lifts > lift').each((_, l) => add('lift', sector, l));
    });
    for (const kind of ['run', 'lift']) if (!items.some((i) => i.kind === kind)) throw new Error(`lakelouise: no ${kind}s in the report`);
    return items;
  },

  sourceChangedAt: (raw) => load(raw)('report').attr('updated'),
} satisfies StatusAdapter;
