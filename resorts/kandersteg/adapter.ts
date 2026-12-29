import * as cheerio from 'cheerio';
import { parseTimeRange, sourceTime } from '../../scripts/lib/hours.ts';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.oeschinensee.ch/live/. Rows with a picture for the state and a text like "Skilift Bire: ‘Offen’
// 09h15–16h30 …", for everything from the gondola to the toilets. Several rows are there twice.

const LIFT = /^(Gondelbahn|Skilift |Kinder- und Anfängerpark)/;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function load(raw: RawResponses) {
  if (!raw.official) throw new Error('kandersteg: missing "official" response');
  return cheerio.load(raw.official);
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = load(raw);
    const items = new Map<string, SourceItem>();
    $('.api_table_row').each((_, row) => {
      const m = /^([^:]+): *(.*)$/.exec(clean($(row).find('.api_text_cell').text()));
      if (!m) return;
      const run = /^Piste (\d+) (.+)$/.exec(m[1]);
      if (!run && !LIFT.test(m[1])) return;
      // The picture loads by script; the plain one is in the <noscript>, whose content is text to the parser.
      const icon = /([\w-]+)\.png/.exec($(row).find('.api_icon_cell noscript').html() ?? '')?.[1] ?? '';
      const status = icon === 'open' || icon === 'closed' ? icon : 'unknown';
      const hours = run ? undefined : parseTimeRange(m[2].replace(/(\d)h(\d)/g, '$1:$2'));
      const item: SourceItem = { kind: run ? 'run' : 'lift', source_id: run?.[1], source_name: run?.[2] ?? m[1], status, raw_status: icon, ...(hours ? { hours } : {}) };
      const key = `${item.kind}:${item.source_name}`;
      const seen = items.get(key);
      items.set(key, seen && seen.status !== status ? { ...seen, status: 'unknown', raw_status: `${seen.raw_status} / ${icon}` } : item);
    });
    const list = [...items.values()];
    for (const kind of ['lift', 'run'] as const) {
      if (!list.some((i) => i.kind === kind)) throw new Error(`kandersteg: no ${kind}s on the page`);
    }
    return list;
  },

  /** "Zuletzt aktualisiert: 28.12.2026 – 21:04:05": when the page was put together. Visitors get that copy for hours. */
  updatedAt(raw, config) {
    const m = /Zuletzt aktualisiert: (\d{2})\.(\d{2})\.(\d{4}) – (\d{2}:\d{2}:\d{2})/.exec(clean(load(raw)('body').text()));
    if (!m) throw new Error('kandersteg: no update time on the page');
    return new Date(sourceTime(`${m[3]}-${m[2]}-${m[1]}T${m[4]}`, config.timezone));
  },
};

export default adapter;
