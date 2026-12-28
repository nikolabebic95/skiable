import * as cheerio from 'cheerio';
import type { ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Sources (both server-rendered):
// - prato: https://pratonevoso.com/inverno/live/aperture/ covers Prato Nevoso and Frabosa Soprana. One li.pn-bulletin-row per
//   item with data-kind (lifts/slopes), data-area (prato/frabosa) and data-state, .pn-bulletin-code and a <strong> name.
//   The page says a state stays valid until the next change, so an old "Ultima variazione" doesn't make it wrong.
// - artesina: https://www.artesina.it/page.asp?pg=mondoleski. Its first section, "Impianti e Piste Artesina", has a table of
//   lifts and one of runs (type, difficulty, name, icon), and one of restaurants, which is skipped. A second section repeats
//   the Prato Nevoso/Frabosa items; it's skipped too, since those come from their own operator.
//
// Status mapping: data-state open/closed and checked.png/unchecked.png -> open/closed, anything else -> unknown.

const AREAS: Record<string, string> = { prato: 'Prato Nevoso', frabosa: 'Frabosa Soprana' };
const KINDS: Record<string, SourceItem['kind']> = { lifts: 'lift', slopes: 'run' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function page(raw: RawResponses, key: string): cheerio.CheerioAPI {
  if (!raw[key]) throw new Error(`mondole: missing raw response "${key}"`);
  return cheerio.load(raw[key]);
}

function pratoItems(raw: RawResponses): SourceItem[] {
  const $ = page(raw, 'prato');
  return $('li.pn-bulletin-row').toArray().flatMap((li): SourceItem[] => {
    const kind = KINDS[$(li).attr('data-kind') ?? ''];
    if (!kind) return [];
    const state = $(li).attr('data-state') ?? '';
    const area = $(li).attr('data-area') ?? '';
    const code = clean($(li).find('.pn-bulletin-code').text());
    const name = clean($(li).find('.pn-bulletin-name strong').text());
    return [{
      kind,
      source_name: kind === 'run' && code ? `${code} ${name}` : name,
      status: state === 'open' || state === 'closed' ? state : 'unknown',
      raw_status: state,
      sector: AREAS[area] ?? area,
    }];
  });
}

function artesinaItems(raw: RawResponses): SourceItem[] {
  const $ = page(raw, 'artesina');
  const section = $('h2').filter((_, h) => clean($(h).text()) === 'Impianti e Piste Artesina').first().parent();
  return section.find('h6').toArray().flatMap((h6) => {
    const kind = /^(IMPIANTI|PISTE) APERT/.exec(clean($(h6).text()))?.[1];
    if (!kind) return [];
    return $(h6).nextAll('table').first().find('tr').toArray().flatMap((tr): SourceItem[] => {
      const icon = ($(tr).find('td').last().find('img').attr('src') ?? '').split('/').pop()!;
      const source_name = clean($(tr).find('strong').first().text());
      const status: ItemStatus = icon === 'checked.png' ? 'open' : icon === 'unchecked.png' ? 'closed' : 'unknown';
      return source_name ? [{ kind: kind === 'PISTE' ? 'run' : 'lift', source_name, status, raw_status: icon, sector: 'Artesina' }] : [];
    });
  });
}

const adapter: StatusAdapter = {
  parse(raw) {
    const items = [...pratoItems(raw), ...artesinaItems(raw)];
    for (const sector of [...Object.values(AREAS), 'Artesina']) {
      for (const kind of ['lift', 'run']) {
        if (!items.some((i) => i.sector === sector && i.kind === kind)) throw new Error(`mondole: no ${kind}s found for ${sector}`);
      }
    }
    return items;
  },
  /** The page that changed longest ago, so that either one freezing is reported. */
  sourceChangedAt(raw) {
    const prato = /Ultima variazione[\s\S]{0,200}?datetime="([^"]+)"/.exec(raw.prato ?? '')?.[1];
    const m = /Ultima Variazione: (\d{2})\.(\d{2})\.(\d{4}) - (\d{2}:\d{2})/.exec(raw.artesina ?? '');
    if (!prato || !m) return undefined;
    // Winter time; an hour off in late March doesn't matter for finding a page that is days old.
    const artesina = `${m[3]}-${m[2]}-${m[1]}T${m[4]}:00+01:00`;
    return Date.parse(prato) < Date.parse(artesina) ? prato : artesina;
  },
};

export default adapter;
