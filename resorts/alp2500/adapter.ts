// Alp 2500: two neighbouring resorts, each with its own snow report.
//
// La Molina: JSON with every run and lift and its open_status, "open" or "closed". The ski touring, snowshoe and off-piste
// circuits in it are left out. `updated` is the report's own time.
//
// Masella: a page with the forecast for one day (in the evening already the next one, so every item says which). It names
// only what will be open, next to how many runs and lifts that is. RUNS and LIFTS are everything Masella has: the runs from
// its piste map (https://www.masella.com/uploads/tinymce/MAPA_DAVANT_2324.pdf, without the ungroomed itineraries) plus the
// ones only the page names, the lifts from https://www.masella.com/ca/paginas/remuntadors. What the page doesn't name is
// closed, but only if as many names were read as it says are open. The page sometimes names one part of a run ("la plana
// superior"); when it names something not listed here, listed items sharing a word with it could be the same, so they are
// unknown unless they are named too.
//
// Both have runs called Pastors, Esquirols, Diagonal and so on. The source_ids keep them apart.
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import { normalizeName } from '../../scripts/lib/match.ts';
import type { ItemKind, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

const RUNS = [
  // Pla de Masella and La Pleta
  'Pastorets', 'Pastors', 'Pista fàcil', 'Telecorda', 'Pla de Masella', 'Racó', 'La Pleta', 'La Freda', 'Eslàlom',
  'La Plana superior', 'La Plana del mig', 'La Plana inferior', 'Enamorats superior', 'Enamorats inferior',
  // Bosc d'Alp
  'Muntanyes Russes', 'Central', 'Central Blava', 'La Cova', 'La Fosca', 'Les Fustes', 'Davallada', "L'Aparador", 'El Llac',
  'Diagonal', 'Volta Maria', 'Travessera', 'Esquirols', 'Clariana', '"S"', 'Mitja Lluna', 'El Savi',
  // La Pia
  'La Corda', "L'Atrevida", 'Caminet', 'Cerdanya', "L'Excursió", 'Amagada', 'Familiar', 'Familiar La Pia', 'Maria de Dalt',
  'Rovellons', 'Sargantana', 'Els Amics', 'Isolada', 'El Refugi', 'Paradís', 'La Mola',
  // La Tosa
  'Dues Estacions superior', 'Dues Estacions inferior', 'Bona Vista', 'Cresta', 'La Carena', 'Camí', 'Coma Pregona',
  'Pala Directa', 'Les Gralles', 'Tartera', 'Tosa Vermella', 'Tosa del Mig', 'Panoràmica superior', 'Panoràmica inferior',
  'Jardí Alpí', 'Serrat', 'Isards', 'Tub', 'Pista Fonda', 'Extrema', 'La Canal', 'Cometa',
  // Coma Oriola
  'Coma Oriola', 'Fons de Coma Oriola', 'Masovera', "L'Estadi superior", "L'Estadi inferior", "L'Escapada", 'Coms de Das',
  'La Feixa', 'Vertical', 'Pou de la Neu', 'Perduda', "L'Alternativa",
];
const LIFTS = [
  'Pastorets', 'Pastors', 'Cinta', 'Telecorda', 'Jardí de Neu', 'Debutants Pla de Masella', 'TGV Masella', 'Masella Jet',
  'Jumbo Tosa', 'La Tosa', 'Rasos', 'Coma Oriola', 'Debutants Coma Oriola', 'Eslàlom la Pleta', 'Parc de neu',
  'Telecorda Freestyle', 'La Pia Express',
];
const MONTHS = ['gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const COMMON_WORDS = new Set(['del', 'les', 'els', 'superior', 'inferior', 'mig', 'masella']);

function response(raw: RawResponses, key: string): string {
  if (!raw[key]) throw new Error(`alp2500: missing "${key}" response`);
  return raw[key];
}

interface LaMolinaReport {
  data: { updated: string; skislopes: { items: LaMolinaItem[] }; skilifts: { items: LaMolinaItem[] } };
}
interface LaMolinaItem {
  name: string;
  open_status: string;
}
const laMolinaReport = (raw: RawResponses) => (JSON.parse(response(raw, 'lamolina')) as LaMolinaReport).data;

function laMolina(raw: RawResponses): SourceItem[] {
  const { skislopes, skilifts } = laMolinaReport(raw);
  return ([['run', skislopes], ['lift', skilifts]] as const).flatMap(([kind, list]) => {
    if (!list?.items?.length) throw new Error(`alp2500: no La Molina ${kind}s`);
    return list.items.map(({ name, open_status }): SourceItem => ({
      kind,
      source_id: `lamolina:${plain(name)}`,
      source_name: name.trim(),
      status: open_status === 'open' || open_status === 'closed' ? open_status : 'unknown',
      raw_status: open_status,
      sector: 'La Molina',
    }));
  });
}

/** For comparing names: "l’aparador" is "L'Aparador", and "La Tosa" is "Tosa". */
const plain = (name: string) => normalizeName(name).replace(/^(?:la|el|les|els|l) /, '');
const words = (name: string) => plain(name).split(' ').filter((w) => w.length > 2 && !COMMON_WORDS.has(w));
const text = (html: string) => html.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, ' ').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

function masellaDay(page: string): { iso: string; label: string } {
  const m = /Previsió pel \S+ (\d{1,2}) (?:de |d')(\S+) de (\d{4})/i.exec(text(page).replace(/’/g, "'"));
  const month = MONTHS.indexOf(m?.[2].toLowerCase() ?? '');
  if (!m || month < 0) throw new Error("alp2500: can't read the day of Masella's report");
  return { iso: `${m[3]}-${String(month + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`, label: `${m[1]} ${MONTHS_EN[month]}` };
}

function masella(raw: RawResponses): SourceItem[] {
  const page = response(raw, 'masella');
  const basis = `as announced for ${masellaDay(page).label}`;
  const runs = /(\d+) pist(?:a|es) obert(?:a|es)/i.exec(page);
  const lifts = /(\d+) remuntadors? en funcionament<\/p>([\s\S]*?)<\/div>/i.exec(page);
  if (!runs || !lifts) throw new Error("alp2500: can't read how many of Masella's runs and lifts are open");
  const runNames = [...page.matchAll(/<span class="color_\d+">([^<]*)<\/span>/g)].map((m) => text(m[1]));
  const liftNames = [...lifts[2].replace(/<!--[\s\S]*?-->/g, '').matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].flatMap((m) => text(m[1]).split(/\s*,\s*/));
  return [
    ...announced('run', RUNS, runNames.filter(Boolean), Number(runs[1]), basis),
    ...announced('lift', LIFTS, liftNames.filter(Boolean), Number(lifts[1]), basis),
  ];
}

function announced(kind: ItemKind, known: string[], open: string[], stated: number, basis: string): SourceItem[] {
  const isKnown = new Set(known.map(plain));
  const isOpen = new Set(open.map(plain));
  const unlisted = open.filter((name) => !isKnown.has(plain(name)));
  const unlistedWords = new Set(unlisted.flatMap(words));
  const complete = open.length === stated;
  const item = (source_name: string, status: ItemStatus, raw_status: string): SourceItem => ({
    kind, source_id: `masella:${plain(source_name)}`, source_name, status, raw_status, basis, sector: 'Masella',
  });
  return [
    ...known.map((name) => {
      if (isOpen.has(plain(name))) return item(name, 'open', 'named as open');
      if (!complete) return item(name, 'unknown', `not named, but ${open.length} names for ${stated} open`);
      if (words(name).some((w) => unlistedWords.has(w))) return item(name, 'unknown', 'not named, but a similar name is');
      return item(name, 'closed', 'not named as open');
    }),
    ...unlisted.map((name) => item(name.charAt(0).toUpperCase() + name.slice(1), 'open', 'named as open')),
  ];
}

const adapter: StatusAdapter = {
  parse: (raw) => [...laMolina(raw), ...masella(raw)],

  hours(raw) {
    const h = parseTimeRange(/horari de remuntadors:\s*de (\d.{0,20})/i.exec(text(response(raw, 'masella')))?.[1]);
    const day = masellaDay(raw.masella).iso;
    return h ? [{ ...h, from: day, to: day, sector: 'Masella' }] : [];
  },

  /** The older of La Molina's "28/12/2026 08:00" and the day of Masella's report, so that one going quiet shows. */
  sourceChangedAt(raw) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}:\d{2})$/.exec(laMolinaReport(raw).updated ?? '');
    return m ? [`${m[3]}-${m[2]}-${m[1]}T${m[4]}`, `${masellaDay(response(raw, 'masella')).iso}T00:00`].sort()[0] : undefined;
  },
};

export default adapter;
