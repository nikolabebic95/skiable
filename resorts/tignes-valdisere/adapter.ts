// Tignes - Val d'Isère: the opening list of tignes.net, for both resorts. The response is JSON with HTML in data.details:
// a .secteur-pistes__row per sector (h3), in it a .datas__titre per list ("3 / 4 remontées mécaniques", "9 / 12 pistes"),
// followed by .datas__details with a .datas__detail per item: .datas__detail-name "<name> - <type>",
// .datas__detail-status with the state as a second class, .datas__detail-horaires "09:00 - 16:00".
//
// Runs of type "Ski Alpin", snowparks, boardercrosses and race stadiums (listed as a snowpark or a fun zone) are kept: the
// lists also have ski touring, cross-country, walking and other fun zones.
// The sector "REMONTEES PIETONS" repeats a lift with its hours for walkers.
//
// A name used in two sectors (SIGNAL) gets a source_id with its sector, so matching.yaml can tell the two apart.
//
// Status mapping: ouvert -> open; ferme, arrete (stopped), hors-periode (out of season) and prevision (planned, not open
// yet) -> closed; else unknown.
import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

const STATUS: Record<string, { status: ItemStatus; basis?: string }> = {
  ouvert: { status: 'open' },
  ferme: { status: 'closed' },
  arrete: { status: 'closed', basis: 'stopped' },
  'hors-periode': { status: 'closed', basis: 'out of season' },
  prevision: { status: 'closed', basis: 'expected to open' },
};

const RUN_TYPES = ['Ski Alpin', 'Snowpark', 'Boardercross'];

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('tignes-valdisere: missing raw response "official"');
    const html = (JSON.parse(raw.official) as { data?: { details?: string } }).data?.details;
    if (!html) throw new Error('tignes-valdisere: no list in the response');
    const $ = cheerio.load(html);
    const items: SourceItem[] = [];
    for (const row of $('.secteur-pistes__row').toArray()) {
      const sector = clean($(row).find('h3').text());
      if (sector === 'REMONTEES PIETONS') continue;
      for (const title of $(row).find('.datas__titre').toArray()) {
        const isLift = clean($(title).text()).endsWith('remontées mécaniques') || clean($(title).text()).endsWith('remontée mécanique');
        for (const el of $(title).next('.datas__details').children('.datas__detail').toArray()) {
          const [, source_name, type] = /^(.*) - (.*)$/.exec(clean($(el).find('.datas__detail-name').text())) ?? [];
          if (!source_name || (!isLift && !RUN_TYPES.includes(type) && !source_name.startsWith('STADE '))) continue;
          const state = $(el).find('.datas__detail-status');
          const code = (state.attr('class') ?? '').split(/\s+/).find((c) => c && c !== 'datas__detail-status') ?? '';
          const hours = /^(\d\d:\d\d) - (\d\d:\d\d)$/.exec(clean($(el).find('.datas__detail-horaires').text()));
          items.push({
            kind: isLift ? 'lift' : 'run',
            source_name,
            ...(STATUS[code] ?? { status: 'unknown' }),
            raw_status: clean(state.text()),
            sector,
            ...(hours ? { hours: { opens: hours[1], closes: hours[2] } } : {}),
          });
        }
      }
    }
    for (const kind of ['run', 'lift']) {
      if (!items.some((i) => i.kind === kind)) throw new Error(`tignes-valdisere: no ${kind}s in the response`);
    }
    return items.map((item) =>
      items.filter((i) => i.kind === item.kind && i.source_name === item.source_name).length > 1
        ? { ...item, source_id: `${item.source_name} (${item.sector})` }
        : item);
  },
};

export default adapter;
