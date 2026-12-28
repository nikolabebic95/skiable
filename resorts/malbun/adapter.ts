import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: Infosnow's text report (not the map that _shared/infosnow.ts reads). One .block per topic, headed "Anlagen (6
// von 6 Anlagen in Betrieb)", "Pisten (11 von 13 Pisten geöffnet)", "Funparks", "Schlittelpisten", ...; only lifts and
// pistes are read. An item is three cells: td.iconBox with its state, td.iconBox with a symbol, td.txtBox with its name.
//
// Status mapping (the number of the state icon, .../status/8/<n>.gif; the report has a legend):
//   1 offen -> open, 2 in Vorbereitung -> closed, 3 geschlossen -> closed, anything else -> unknown
//
// Hours: the "Betriebszeiten Anlagen" remark, and "Sesselbahn Hochegg fährt von 8.30 bis 16.00 Uhr" for one lift.
// Lift types ("Sesselbahn", "Skilift") are dropped from the names, as the map doesn't have them.

const STATUS: Record<string, ItemStatus> = { 1: 'open', 2: 'closed', 3: 'closed' };
const LIFT_TYPE = /^(Sesselbahn|Skilift) /;
const OWN_HOURS = /(?:Sesselbahn|Skilift) ([^.,;]+?) fährt von ([\d.:]+ bis [\d.:]+)/g;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function page(raw: RawResponses) {
  if (!raw.infosnow) throw new Error('malbun: missing "infosnow" response');
  const $ = cheerio.load(raw.infosnow);
  const block = (title: string) => $('.block').filter((_, b) => clean($(b).children('h1').text()).startsWith(`${title} (`));
  const remark = (label: string) =>
    clean(block('Anlagen').find('.rLabel').filter((_, td) => clean($(td).text()) === label).next('.rText').text());
  return { $, block, remark };
}

const adapter: StatusAdapter = {
  parse(raw) {
    const { $, block, remark } = page(raw);
    const read = (title: string, kind: ItemKind) =>
      block(title).find('td.txtBox').toArray().flatMap((td): SourceItem[] => {
        const name = clean($(td).text()).replace(/"/g, '');
        if (!name) return [];
        const code = /\/status\/\d+\/(\d+)\./.exec($(td).prev().prev().find('img').attr('src') ?? '')?.[1];
        return [{ kind, source_name: kind === 'lift' ? name.replace(LIFT_TYPE, '') : name, status: STATUS[code ?? ''] ?? 'unknown', raw_status: code }];
      });
    const lifts = read('Anlagen', 'lift');
    const runs = read('Pisten', 'run');
    if (!lifts.length || !runs.length) {
      throw new Error(`malbun: parsed ${lifts.length} lifts and ${runs.length} runs from infosnow; expected both > 0`);
    }
    for (const [, name, range] of remark('Bemerkungen').matchAll(OWN_HOURS)) {
      const lift = lifts.find((l) => l.source_name === name);
      const hours = parseTimeRange(range);
      if (lift && hours) lift.hours = hours;
    }
    return [...runs, ...lifts];
  },
  hours(raw) {
    const hours = parseTimeRange(page(raw).remark('Betriebszeiten Anlagen'));
    return hours ? [hours] : [];
  },
  sourceChangedAt(raw) {
    const m = /Letzte Änderung: (\d{2})\.(\d{2})\.(\d{4}) (\d{2}:\d{2})/.exec(clean(page(raw).$('.box').text()));
    return m ? `${m[3]}-${m[2]}-${m[1]}T${m[4]}:00` : undefined;
  },
};

export default adapter;
