import * as cheerio from 'cheerio';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseValgardenaLifts, valgardenaStatus } from '../_shared/valgardena-it.ts';

// Sources: the Val Gardena tourism board's server-rendered pages (they cover Alpe di Siusi too).
//   slopes: https://www.valgardena.it/en/winter-holidays-dolomites/slopes-ski-lifts/open-slopes/
//     Sector captions (div.row.row-caption), then one div.row per run: .col.name span.important (name),
//     .col.state-label (span.icon-check = open, span.icon-cross = closed, plus "opened"/"closed"), .difficulty.
//     Different runs can share a name (the red and the blue "Sef"), so those get "Sef (Easy)" as source_id.
//   lifts: the shared all-valleys lift page, see ../_shared/valgardena-it.ts; only Val Gardena's sectors are kept.
//     The two "Panorama" lifts get their number: "Panorama (no. 43)".

export const LIFT_SECTORS = [
  'Selva - Dantercepies',
  'Selva - Plan de Gralba',
  'Selva - Passo Sella',
  'S. Cristina - Ciampinoi - Selva',
  'S. Cristina - Monte Pana',
  'Ortisei - Resciesa - Col Raiser - S. Cristina',
  'Ortisei - Palmer - Furdenan',
  'Alpe di Siusi',
];

function parseSlopes(html: string): SourceItem[] {
  const $ = cheerio.load(html);
  const items: SourceItem[] = [];
  let sector: string | undefined;
  $('div.row').each((_, el) => {
    const $el = $(el);
    if ($el.hasClass('row-caption')) {
      sector = $el.text().replace(/\s+/g, ' ').trim();
      return;
    }
    const name = $el.children('.col.name').find('span.important').first().text().replace(/\s+/g, ' ').trim();
    const state = $el.children('.col.state-label');
    if (!name || !state.length) return;
    const classes = state.find('[class*="icon-"]').first().attr('class') ?? '';
    const difficulty = $el.children('.difficulty').children('span').last().text().trim();
    items.push({
      kind: 'run',
      source_name: name,
      status: valgardenaStatus(classes),
      raw_status: [classes, state.text().replace(/\s+/g, ' ').trim(), difficulty].filter(Boolean).join('; '),
      ...(sector ? { sector } : {}),
    });
  });
  return items;
}

/** Gives items that share a name a source_id of name + label, but only where the label tells them apart. */
function labelRepeats(items: SourceItem[], label: (item: SourceItem) => string | undefined): SourceItem[] {
  return items.map((item) => {
    const own = label(item);
    const others = items.filter((i) => i !== item && i.source_name === item.source_name);
    if (!own || !others.length || others.some((i) => label(i) === own)) return item;
    return { ...item, source_id: `${item.source_name} (${own})` };
  });
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.slopes) throw new Error('valgardena: missing "slopes" response');
    const runs = parseSlopes(raw.slopes);
    const lifts = parseValgardenaLifts(raw.lifts, LIFT_SECTORS, 'valgardena');
    if (runs.length === 0 || lifts.length === 0) {
      throw new Error(`valgardena: parsed ${lifts.length} lifts and ${runs.length} runs; expected both > 0`);
    }
    return [
      ...labelRepeats(runs, (r) => r.raw_status?.split('; ')[2]),
      ...labelRepeats(lifts, (l) => l.raw_status?.match(/^no\. \d+/)?.[0]),
    ];
  },
};

export default adapter;
