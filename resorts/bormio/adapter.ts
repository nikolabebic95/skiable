import * as cheerio from 'cheerio';
import type { Hours, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTime, parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: https://www.bormio.eu/it/live-info/impianti-e-piste (server-rendered). One div.piste-overview per ski area with
// an <h3> name, .last-update ("25 dicembre 2026 18:44:40") and two lists, "Situazione impianti" (lifts) and
// "Situazione piste" (runs). Each <dt> has a status icon, a type icon and the name. Only "Ski area Bormio" is used.
//
// Status mapping (the first icon's alt text): Aperto -> open, Chiuso -> closed, anything else -> unknown.
//
// Names start with the official number or letter ("4 - Pian dei Larici", "A4 Stelvio"). It isn't used as source_id:
// OpenStreetMap has other numbers and letters for the same lifts and runs, so it would match the wrong ones.
//
// The only hours that parse are the access gondola's, in the text above the lists: "cabinovia Bormio-Bormio 2000
// 8.30-17.00 (ultima corsa in salita ore 16:30)".

const AREA = 'Ski area Bormio';
const GONDOLA = 'Bormio - Bormio 2000';
const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function mapStatus(alt: string): ItemStatus {
  if (alt === 'Aperto') return 'open';
  if (alt === 'Chiuso') return 'closed';
  return 'unknown';
}

function area(raw: Record<string, string>) {
  if (!raw.impianti) throw new Error('bormio: missing raw response "impianti"');
  const $ = cheerio.load(raw.impianti);
  const el = $('.piste-overview').filter((_, e) => clean($(e).find('h3').first().text()) === AREA).first();
  if (!el.length) throw new Error(`bormio: "${AREA}" not found on the page`);
  return { $, el };
}

function gondolaHours(text: string): Hours | undefined {
  const m = /cabinovia[^()]*?2000\s+([\d.:]+\s*-\s*[\d.:]+)\s*(?:\(([^)]*)\))?/i.exec(text);
  const hours = parseTimeRange(m?.[1]);
  const last = parseTime(m?.[2]);
  return hours && { ...hours, ...(last ? { last_ascent: last } : {}) };
}

const adapter: StatusAdapter = {
  parse(raw) {
    const { $, el } = area(raw);
    const list = (title: string) => el.find('h4').filter((_, h) => clean($(h).text()) === title).first().next('dl').find('dt').toArray()
      .map((dt) => {
        const alt = $(dt).find('img').first().attr('alt') ?? '';
        return { name: clean($(dt).text()), status: mapStatus(alt), raw_status: alt };
      });

    const hours = gondolaHours(clean(el.find('.well').first().text()));
    const lifts = list('Situazione impianti').map(({ name, ...s }): SourceItem => {
      const source_name = name.replace(/^\d+\s*(?:-\s*)?/, '');
      return { kind: 'lift', source_name, ...s, ...(source_name === GONDOLA && hours ? { hours } : {}) };
    });
    const runs = list('Situazione piste').map(({ name, ...s }): SourceItem => ({ kind: 'run', source_name: name, ...s }));
    if (!lifts.length || !runs.length) {
      throw new Error(`bormio: unrecognised page structure (parsed ${lifts.length} lifts, ${runs.length} runs)`);
    }
    return [...lifts, ...runs];
  },
  sourceChangedAt(raw) {
    const m = /(\d{1,2}) ([a-z]+) (\d{4}) (\d{2}:\d{2}:\d{2})/.exec(clean(area(raw).el.find('.last-update').text()));
    const month = m ? MONTHS.indexOf(m[2]) + 1 : 0;
    return m && month ? `${m[3]}-${String(month).padStart(2, '0')}-${m[1].padStart(2, '0')}T${m[4]}` : undefined;
  },
};

export default adapter;
