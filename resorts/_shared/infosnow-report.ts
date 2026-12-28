// Infosnow's report as many Swiss resorts embed it on their site (https://www.infosnow.ch/~apgmontagne/?type=ajax&tab=web-wi-js&lang=de&id=<station>&saison=1).
// It is a script that sets innerHTML to one box per topic, with ids like isCBox228_1: the station, then 1 for lifts, 2 for
// pistes, -6 for season and hours. A page can have neighbouring stations' boxes too, so only the station in the
// source's URL is read. An item is its state's icon (…/state/3/<n>.svg), its symbol (…/color/<n>.svg, the same symbols as on
// Infosnow's maps) and "5a • Lachen (1.5 km)".
//
// Status mapping (the number of the state's icon, which is the same in every language):
//   1 offen -> open, 2 in Vorbereitung -> closed, 3 geschlossen -> closed, anything else (0 keine Meldung) -> unknown
import * as cheerio from 'cheerio';
import { parseDate, parseTimeRange } from '../../scripts/lib/hours.ts';
import { normalizeRef } from '../../scripts/lib/match.ts';
import type { HoursPeriod, ItemKind, ItemStatus, RawResponses, ResortConfig, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { KINDS } from './infosnow.ts';

const KEY = 'infosnow';
const BOXES: [ItemKind, number][] = [['run', 2], ['lift', 1]];
const STATES: Record<string, ItemStatus> = { 1: 'open', 2: 'closed', 3: 'closed' };

const clean = (s: string) => s.replace(/\u00ad/g, '').replace(/\s+/g, ' ').trim();

function report(raw: RawResponses, config: ResortConfig) {
  if (!raw[KEY]) throw new Error(`${config.id}: missing "${KEY}" response`);
  const station = /[?&]x?id=(\d+)/.exec(config.status_sources.find((s) => s.key === KEY)?.url ?? '')?.[1];
  if (!station) throw new Error(`${config.id}: no station id in the "${KEY}" source's URL`);
  const html = /innerHTML\s*=\s*'((?:[^'\\]|\\[^])*)'/.exec(raw[KEY])?.[1].replace(/\\([^])/g, '$1');
  const $ = cheerio.load(html ?? '');
  return { $, box: (n: number) => $(`[id="isCBox${station}_${n}"]`) };
}

function readItems(raw: RawResponses, config: ResortConfig, runSymbols: number[]): SourceItem[] {
  const { $, box } = report(raw, config);
  return BOXES.flatMap(([kind, n]) => {
    const items = box(n).find('.isRec').toArray().flatMap((rec): (SourceItem & { number?: string })[] => {
      const icon = (pattern: RegExp) => $(rec).children('img.isIco').toArray().map((i) => pattern.exec(i.attribs.src ?? '')?.[1]).find(Boolean);
      // The lifts' box also has tubing and night skiing.
      const symbol = icon(/\/color\/(\d+)/) ?? '';
      if (KINDS[symbol] !== kind && !(kind === 'run' && runSymbols.includes(Number(symbol)))) return [];
      const [, number, rest] = /^(?:(\S+) • ?)?(.*)$/.exec(clean($(rec).children('.isTxt').text()))!;
      // Splügen repeats the number in the name: "1 • (1) Talpiste".
      const name = rest.replace(/ ?\([\d.,]+ k?m\)$/, '').replace(/^\((\S+)\) /, (all, n) => (n === number ? '' : all));
      const state = icon(/\/state\/\d+\/(\d+)\./);
      return [{ kind, source_name: name, status: STATES[state ?? ''] ?? 'unknown', ...(state ? { raw_status: state } : {}), number }];
    });
    // A number two items share would find the wrong one's line on the map.
    const uses = (number?: string) => items.filter((i) => normalizeRef(i.number) === normalizeRef(number)).length;
    return items.map(({ number, ...item }) => ({ ...item, ...(number && uses(number) === 1 ? { source_id: number } : {}) }));
  });
}

/** The adapter for a resort whose `infosnow` source is Infosnow's report. `runSymbols` are symbols that aren't a run's, but
 *  stand for one in this station's list of pistes. */
export function infosnowReportAdapter({ runSymbols = [] }: { runSymbols?: number[] } = {}) {
  return {
    parse(raw, config) {
      const items = readItems(raw, config, runSymbols);
      for (const kind of ['lift', 'run']) {
        if (!items.some((i) => i.kind === kind)) throw new Error(`${config.id}: no ${kind}s in the "${KEY}" response`);
      }
      return items;
    },
    // "19.12.2026 - 14.03.2027: Winter", then "Mo - So : 08:30 - 16:30 Uhr". Hours for some weekdays only are left out.
    // In French there are no weekdays: "Heures d'exploitation: 09:00 Heure jusqu'à 16:30 Heure".
    hours(raw, config) {
      const { $, box } = report(raw, config);
      let season: Pick<HoursPeriod, 'from' | 'to'> = {};
      return box(-6).find('.isC_NF > div').toArray().flatMap((div): HoursPeriod[] => {
        const text = clean($(div).text());
        const dates = /^(\d+\.\d+\.\d{4}) - (\d+\.\d+\.\d{4})/.exec(text);
        if (dates) season = { from: parseDate(dates[1]), to: parseDate(dates[2]) };
        const french = /^Heures d'exploitation: (\d+:\d+) Heure jusqu'à (\d+:\d+)/.exec(text);
        const hours = french ? parseTimeRange(`${french[1]} - ${french[2]}`) : /^Mo - So ?:/.test(text) ? parseTimeRange(text) : undefined;
        return hours ? [{ ...hours, ...season }] : [];
      });
    },
    sourceChangedAt(raw, config) {
      const m = /Letzte Änderung: (\d{2})\.(\d{2})\.(\d{4}) (\d{2}:\d{2})/.exec(clean(report(raw, config).$('.isD').text()));
      return m ? `${m[3]}-${m[2]}-${m[1]}T${m[4]}:00` : undefined;
    },
  } satisfies StatusAdapter;
}
