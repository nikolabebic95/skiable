import { load } from 'cheerio';
import { parseDate, parseTime } from '../../scripts/lib/hours.ts';
import type { HoursPeriod, ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the "Anlagen- & Pistenstatus" page of ok-bergbahnen.com, in the HTML itself. One card per mountain:
//   <article data-berg="nebelhorn"> … <h3 class="okb-status__name">Nebelhorn</h3>
//     <div class="okb-status__panel-group">
//       <div class="okb-status__panel-title">Pisten:</div>          also "Lifte:", and parks, sledging, walks, parking, food
//       <li class="okb-status__panel-row">
//         <span class="okb-status__panel-name"><span class="okb-status__panel-badge">6</span> Talabfahrt-Seealpe</span>
//         <span class="okb-status__tag">geöffnet</span>             geöffnet | geschlossen | in Vorbereitung
//
// Ids: Fellhorn, Kanzelwand, Nebelhorn and Söllereck each have their own 1, 2, 3, so a run's id is the mountain and its
// number ("Nebelhorn 6"). A number that is on a mountain twice (as a piste and as a ski route, or blue and red) can't be
// an id; those runs go by name.
//
// "Einrichtungen:" lists snow parks among viewpoints and coasters. The Crystal parks are read as runs, as OpenStreetMap has
// them; it has none of the other parks.
//
// "Stand: …" on the page is the time of the request, not of the last change, so it isn't used.
//
// Hours: each card has the mountain's season, first ascent and last descent. Where they differ by lift or station, the
// earliest and the latest count.

const KINDS: Record<string, ItemKind> = { 'Lifte:': 'lift', 'Pisten:': 'run', 'Einrichtungen:': 'run' };
const PARK = /\bCrystal\b/;
const STATUS: Record<string, ItemStatus> = { geöffnet: 'open', geschlossen: 'closed', 'in vorbereitung': 'closed' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function cards(html: string | undefined) {
  const $ = load(html ?? '');
  const list = $('[data-berg]').toArray().map((card) => ({ card: $(card), sector: clean($(card).find('.okb-status__name').first().text()) }));
  if (!list.length) throw new Error('oberstdorf-kleinwalsertal: no mountains on the page; page format changed?');
  return { $, list };
}

const adapter: StatusAdapter = {
  parse(raw) {
    const { $, list } = cards(raw.official);
    return list.flatMap(({ card, sector }) => {
      const rows = card.find('.okb-status__panel-group').toArray().flatMap((group) => {
        const title = clean($(group).find('.okb-status__panel-title').text());
        const kind = KINDS[title];
        if (!kind) return [];
        const list = $(group).find('.okb-status__panel-row').toArray().map((row) => {
          const label = $(row).find('.okb-status__panel-name');
          const number = clean(label.find('.okb-status__panel-badge').text());
          label.find('.okb-status__panel-badge').remove();
          return { title, kind, number, name: clean(label.text()), state: clean($(row).find('.okb-status__tag').text()) };
        });
        return title === 'Einrichtungen:' ? list.filter((r) => PARK.test(r.name)) : list;
      });
      for (const [kind, title] of [['lift', 'Lifte:'], ['run', 'Pisten:']]) {
        if (!rows.some((r) => r.title === title)) throw new Error(`oberstdorf-kleinwalsertal: no ${kind}s for "${sector}"; page format changed?`);
      }
      return rows.map(({ kind, number, name, state }): SourceItem => {
        const unique = number && rows.filter((r) => r.number === number).length === 1;
        return {
          kind,
          source_name: number ? `${number} ${name}` : name,
          ...(unique ? { source_id: `${sector} ${number}` } : {}),
          status: STATUS[state.toLowerCase()] ?? 'unknown',
          raw_status: state,
          sector,
        };
      });
    });
  },

  hours(raw) {
    const { $, list } = cards(raw.official);
    return list.flatMap(({ card, sector }): HoursPeriod[] => {
      const box = card.find('.okb-status__hours').first();
      const times = (label: string) => box.find('.okb-oeffnungszeiten__hour').toArray()
        .filter((h) => clean($(h).find('.okb-oeffnungszeiten__hour-label').text()) === label)
        .flatMap((h) => clean($(h).text()).match(/\d{1,2}:\d{2}/g) ?? []).map((t) => parseTime(t)!).sort();
      const seasons = box.find('.okb-oeffnungszeiten__fact dd').toArray()
        .map((dd) => /^(\S+) - (\S+)$/.exec(clean($(dd).text()))).filter((m) => !!m);
      const from = seasons.map((m) => parseDate(m[1])!).sort()[0];
      const to = seasons.map((m) => parseDate(m[2])!).sort().at(-1);
      const opens = times('Erste Bergfahrt')[0];
      const closes = times('Letzte Talfahrt').at(-1);
      return from && to && opens && closes ? [{ sector, from, to, opens, closes }] : [];
    });
  },
};

export default adapter;
