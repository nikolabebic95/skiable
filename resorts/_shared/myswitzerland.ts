// The Swiss tourism board's snow reports, https://snow.myswitzerland.com/schneebericht/<resort>-<number>/: one page per resort, with
// what the resort itself reports. The page dates the report, so it can also tell whether a resort's own undated page is current. For a
// resort that stopped reporting it says "Station liefert keine aktuellen Daten!" and shows no date or lists.
import * as cheerio from 'cheerio';
import type { SourceItem } from '../../scripts/lib/types.ts';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** For `sourceChangedAt`: "Letzte Aktualisierung: 28.12.2026, 04:05" as local ISO 8601. */
export function snowReportTime(html: string | undefined): string | undefined {
  const m = /Letzte Aktualisierung: (\d{2})\.(\d{2})\.(\d{4}), (\d{2}:\d{2})/.exec(html ?? '');
  return m ? `${m[3]}-${m[2]}-${m[1]}T${m[4]}:00` : undefined;
}

/** The lifts, by the "Zustand" in each one's tooltip. Empty when the resort doesn't report them one by one. */
export function snowReportLifts(html: string): SourceItem[] {
  const $ = cheerio.load(html);
  return $('.StatusTable--title:has([id^="tooltip_lift"])').map((_, el): SourceItem => {
    const state = /Zustand: (\S+)/.exec(clean($(el).find('[id^="tooltip_lift"]').text()))?.[1] ?? '';
    const status = state === 'Offen' ? 'open' : state === 'Geschlossen' ? 'closed' : 'unknown';
    return { kind: 'lift', source_name: clean($(el).contents().not('button, div').text()), status, raw_status: state };
  }).get();
}