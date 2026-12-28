// Les Orres: the snow report on lesorres.com (server-rendered). Inside .piste-remontees each sector is a .col-md-6 with its
// name in h3, a .remontees table (lifts: name, hours, state) and a .pistes table (runs: colour, name, state). The state is
// the second class of td.ouverture. A note about a run is in a row of its own right after it (td.commentaire). Sledging,
// snow parks, snowshoeing and ski touring are in other blocks and left out.
//
// Status mapping: ouvert-ouvert -> open, but unknown when the note says only part of the run is open; ouvert-fermé ->
// closed; ouvert-prévision-douverture (planned to open, not open yet) -> closed; else unknown.
import * as cheerio from 'cheerio';
import type { Hours, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

const STATUS: Record<string, { status: ItemStatus; basis?: string }> = {
  'ouvert-ouvert': { status: 'open' },
  'ouvert-fermé': { status: 'closed' },
  'ouvert-prévision-douverture': { status: 'closed', basis: 'planned to open' },
};
const TABLES: { kind: SourceItem['kind']; table: string; name: string }[] = [
  { kind: 'lift', table: '.remontees', name: '.name-rem' },
  { kind: 'run', table: '.pistes', name: '.name' },
];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const clean = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim();

const page = (raw: RawResponses) => {
  if (!raw.official) throw new Error('lesorres: missing raw response "official"');
  return cheerio.load(raw.official);
};

/** What a note says about how much is open: "uniquement le bas", "Haut de piste Fermé", "les 2 premiers Murs". Other notes (snow, transfers) don't limit it. */
function limitation(note: string): string | undefined {
  const top = /\b(haut|haute|sup[ée]rieure?)\b/i.test(note);
  const bottom = /\b(bas|basse|inf[ée]rieure?)\b/i.test(note);
  if (top !== bottom) return `only the ${top !== /ferm/i.test(note) ? 'upper' : 'lower'} part is open`;
  if (top || /partiel|uniquement|seulement|ferm|\bmurs?\b|moiti[ée]/i.test(note)) return 'only partly open';
  return undefined;
}

/** "09 h 05<br>16 h 30", as text "09 h 0516 h 30". */
function readHours(s: string): Hours | undefined {
  const m = /^(\d\d) h (\d\d) ?(\d\d) h (\d\d)$/.exec(s);
  return m && m[1] + m[2] < m[3] + m[4] ? { opens: `${m[1]}:${m[2]}`, closes: `${m[3]}:${m[4]}` } : undefined;
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = page(raw);
    const items: SourceItem[] = [];
    for (const block of $('.piste-remontees .col-md-6').toArray()) {
      const sector = clean($(block).find('h3').first().text());
      for (const { kind, table, name } of TABLES) {
        for (const row of $(block).find(`${table} tr`).toArray()) {
          const source_name = clean($(row).children(name).text());
          if (!source_name) continue;
          const code = clean($(row).children('.ouverture').attr('class') ?? '').split(' ').find((c) => c !== 'ouverture') ?? '';
          const state = STATUS[code] ?? { status: 'unknown' };
          const basis = state.status === 'open' ? limitation(clean($(row).next().children('.commentaire').text())) : undefined;
          const hours = readHours(clean($(row).children('.horaire').text()));
          items.push({ kind, source_name, ...(basis ? { status: 'unknown', basis } : state), raw_status: code, sector, ...(hours ? { hours } : {}) });
        }
      }
    }
    for (const kind of ['run', 'lift']) {
      if (!items.some((i) => i.kind === kind)) throw new Error(`lesorres: no ${kind}s on the page`);
    }
    return items;
  },
  sourceChangedAt(raw) {
    const m = /(\d{1,2}) (\p{L}+) (\d{4}) - (\d{2})h(\d{2})$/u.exec(clean(page(raw)('.infos-meteo-piste-wrapper .updated-on').first().text()));
    const month = m ? MONTHS.indexOf(m[2].toLowerCase()) + 1 : 0;
    return m && month ? `${m[3]}-${String(month).padStart(2, '0')}-${m[1].padStart(2, '0')}T${m[4]}:${m[5]}:00` : undefined;
  },
};

export default adapter;
