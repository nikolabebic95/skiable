import * as cheerio from 'cheerio';
import type { HoursPeriod, ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import { localDate } from '../../scripts/lib/schedule.ts';
import { inRecentYear } from '../_shared/yearless.ts';

// Source: https://www.bydalsfjallen.se/liftar-pister-vader/, with a list of lifts and one of slopes for Bydalen and for
// Gräftåvallen. Bydalen's are divided by <h4> into LÅGZON (lower zone), HÖGZON (upper zone) and ÖVRIGT (other).
// The first icon of a row is its state: check.svg -> open, x-mark.svg -> closed, anything else -> unknown.
// The page's cross-country lists are left out.

const SECTIONS: [cls: string, kind: ItemKind, area: string][] = [
  ['lifts-bydalen-section-container', 'lift', 'Bydalen'],
  ['pists-bydalen-section-container', 'run', 'Bydalen'],
  ['lifts-graftavallen-section-container', 'lift', 'Gräftåvallen'],
  ['pists-graftavallen-section-container', 'run', 'Gräftåvallen'],
];
const ZONES: Record<string, string> = { LÅGZON: 'Bydalen lågzon', HÖGZON: 'Bydalen högzon' };
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function page(raw: Record<string, string>) {
  if (!raw.official) throw new Error('bydalsfjallen: missing raw response "official"');
  return cheerio.load(raw.official);
}

function mapStatus(icon: string): ItemStatus {
  if (icon === 'check.svg') return 'open';
  if (icon === 'x-mark.svg') return 'closed';
  return 'unknown';
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = page(raw);
    const items: SourceItem[] = [];
    for (const [cls, kind, area] of SECTIONS) {
      let sector = area;
      const before = items.length;
      for (const el of $(`.${cls}`).find('h4, .lifts-item').toArray()) {
        if (el.name === 'h4') {
          sector = ZONES[clean($(el).text())] ?? area;
          continue;
        }
        // "(Belyst)" means that the lift is lit.
        const name = clean($(el).find('p').first().text()).replace(/ \(Belyst\)$/, '');
        const icon = ($(el).find('img').first().attr('src') ?? '').split('/').pop()!;
        if (name) items.push({ kind, source_name: name, status: mapStatus(icon), raw_status: icon, sector });
      }
      if (items.length === before) throw new Error(`bydalsfjallen: nothing found in "${cls}"`);
    }
    return items;
  },

  hours(raw) {
    const $ = page(raw);
    const drommen = parseTimeRange(/Drommen:[^A-Za-zÅÄÖåäö]*/.exec($('.info-section-container').text())?.[0]);
    return $('.openinghours-in-lifts-container')
      .toArray()
      .flatMap((el): HoursPeriod[] => {
        const sector = ZONES[clean($(el).find('h4').text())];
        const hours = parseTimeRange($(el).find('p').text());
        if (!sector || !hours) return [];
        const later = sector === ZONES.LÅGZON && drommen && drommen.closes > hours.closes;
        return [{ ...hours, sector, ...(later ? { note: `Drommen until ${drommen.closes} on some days` } : {}) }];
      });
  },

  // "Senast uppdaterad: Idag kl 07:25" (today), "Igår kl …" (yesterday) or "26 dec. kl …"
  sourceChangedAt(raw, config) {
    const m = /Senast uppdaterad:\s*(?:(Idag|Igår)|(\d{1,2}) ([a-zå]{3})[a-zå]*\.?(?: \d{4})?),? kl\.? (\d{1,2})[:.](\d{2})/i.exec(clean(page(raw)('body').text()));
    if (!m) return undefined;
    if (m[1]) {
      const day = new Date(Date.now() - (m[1].toLowerCase() === 'idag' ? 0 : 86_400_000));
      return `${localDate(day, config.timezone)}T${m[4].padStart(2, '0')}:${m[5]}:00`;
    }
    const month = MONTHS.indexOf(m[3].toLowerCase());
    return month < 0 ? undefined : inRecentYear(month + 1, Number(m[2]), Number(m[4]), Number(m[5]));
  },
};

export default adapter;
