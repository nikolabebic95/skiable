import * as cheerio from 'cheerio';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseValgardenaLifts, valgardenaStatus } from '../_shared/valgardena-it.ts';

// Sources: the Val Gardena tourism board's server-rendered pages (they cover Alpe di Siusi too).
//   slopes: https://www.valgardena.it/en/winter-holidays-dolomites/slopes-ski-lifts/open-slopes/
//     Sector captions (div.row.row-caption), then one div.row per run: .col.name span.important (name),
//     .col.state-label (span.icon-check = open, span.icon-cross = closed, plus "opened"/"closed"), .difficulty.
//     Run names repeat between sectors ("Sef", "Val Setus"); the sector disambiguates them in matching.yaml.
//   lifts: the shared all-valleys lift page, see ../_shared/valgardena-it.ts; only Val Gardena's sectors are kept.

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

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.slopes) throw new Error('valgardena: missing "slopes" response');
    const runs = parseSlopes(raw.slopes);
    const lifts = parseValgardenaLifts(raw.lifts, LIFT_SECTORS, 'valgardena');
    if (runs.length === 0 || lifts.length === 0) {
      throw new Error(`valgardena: parsed ${lifts.length} lifts and ${runs.length} runs; expected both > 0`);
    }
    return [...runs, ...lifts];
  },
};

export default adapter;
