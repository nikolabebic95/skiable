// The snow report of the Aramón resorts in Spain: https://www.aramon.com/<resort>/partes/parteNieve?prevision=1
//
// `prevision=1` matters. Without it the page shows whichever report was issued last, and from about noon that is the
// forecast for the next day ("Previsión de apertura para mañana"), with the same layout and states. `prevision=1` is
// always the day's own report ("Parte de nieve diario"), so any other title is refused.
//
// The page is server-rendered. #sectors has one .section-faqs__item per sector, with a .score-list for its runs ("Pistas")
// and one for its lifts ("Remontes"). Each .score-item has the name, the state in a class of its .tag-legend, and the
// colour or the kind of lift as text. The rest of the page repeats the totals, so the sources set
// `stop_at: id="specials-tracks"`, the section after the sectors.
//
// States, by the page's own legend and totals:
//   open    "Abierta"                -> open
//   warning "Parcialmente abierta"   -> open, as the page counts it
//   process "En proceso de apertura" -> closed: being prepared, and the page doesn't count it as open
//   close   "Cerrada"                -> closed
//   anything else                    -> unknown
import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { sourceTime } from '../../scripts/lib/hours.ts';
import { canonicalName } from '../../scripts/lib/match.ts';

const TITLE = 'Parte de nieve diario';
const LISTS: Record<string, ItemKind> = { Pistas: 'run', Remontes: 'lift' };
const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  open: { status: 'open' },
  warning: { status: 'open', basis: 'partly open' },
  process: { status: 'closed', basis: 'being prepared to open' },
  close: { status: 'closed' },
};
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function load(raw: RawResponses, resortId: string) {
  if (!raw.aramon) throw new Error(`${resortId}: missing "aramon" response`);
  const $ = cheerio.load(raw.aramon);
  const title = clean($('.intro-page__title').first().text());
  if (title !== TITLE) throw new Error(`${resortId}: expected the report "${TITLE}", got "${title}"`);
  return $;
}

/** The adapter for a resort whose `aramon` source is its snow report. */
export function aramonAdapter() {
  return {
    parse(raw, config) {
      const $ = load(raw, config.id);
      const items: SourceItem[] = [];
      $('#sectors .section-faqs__item').each((_, el) => {
        const sector = clean($(el).find('.section-faqs__question').first().text());
        $(el).find('.score-list').each((_, list) => {
          const kind = LISTS[clean($(list).find('.score-list__title').first().text())];
          if (!kind) return;
          $(list).find('.score-list__content .score-item').each((_, item) => {
            const tag = $(item).find('.tag-legend').first();
            const state = /tag-legend--(\S+)/.exec(tag.attr('class') ?? '')?.[1] ?? '';
            items.push({
              kind,
              source_name: clean($(item).find('.score-item__text').first().text()),
              ...(STATES[state] ?? { status: 'unknown' }),
              raw_status: clean(`${state} ${tag.text()}`),
              sector,
            });
          });
        });
      });
      for (const kind of Object.values(LISTS)) {
        if (!items.some((i) => i.kind === kind && i.status !== 'unknown')) throw new Error(`${config.id}: no ${kind}s with a state in the "aramon" response`);
      }
      // Different runs can share a name; the sector tells them apart.
      const nameOf = (i: SourceItem) => `${i.kind}:${canonicalName(i.source_name)}`;
      const uses = new Map<string, number>();
      for (const i of items) uses.set(nameOf(i), (uses.get(nameOf(i)) ?? 0) + 1);
      return items.map((i) => (uses.get(nameOf(i))! > 1 ? { ...i, source_name: `${i.source_name} (${i.sector})` } : i));
    },

    /** "Emitido a las 9:46 h del 25 de diciembre de 2026", in the resort's time. */
    updatedAt(raw, config) {
      const text = clean(load(raw, config.id)('.intro-page__desc').first().text());
      const m = /(\d{1,2}):(\d{2}) h del (\d{1,2}) de ([a-z]+) de (\d{4})/i.exec(text);
      const month = m ? MONTHS.indexOf(m[4].toLowerCase()) + 1 : 0;
      if (!m || !month) throw new Error(`${config.id}: unexpected time of issue "${text}"`);
      const pad = (n: string | number) => String(n).padStart(2, '0');
      return new Date(sourceTime(`${m[5]}-${pad(month)}-${pad(m[3])}T${pad(m[1])}:${m[2]}`, config.timezone));
    },
  } satisfies StatusAdapter;
}
