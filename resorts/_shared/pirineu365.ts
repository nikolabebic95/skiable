// The snow report of the Catalan ski areas on pirineu365.cat, all in the same API:
// https://api.pirineu365.cat/api/v1/web/stations/<id>/report?days_offset=0&format=json&language=ca
//
//   La Molina 15, Vall de Núria 16, Vallter 17, Espot 18, Port Ainé 19, Boí Taüll 20
//
// JSON with every run and lift and its open_status, "open" or "closed". The ski touring, snowshoe and off-piste circuits in
// it are left out. `updated` is the report's own time; it's issued in the morning.
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

interface ReportItem {
  name: string;
  open_status: string;
}
interface Report {
  data: { updated: string; skislopes: { items: ReportItem[] }; skilifts: { items: ReportItem[] } };
}

function report(raw: RawResponses, key: string, resortId: string) {
  if (!raw[key]) throw new Error(`${resortId}: missing "${key}" response`);
  return (JSON.parse(raw[key]) as Report).data;
}

export function pirineu365Items(raw: RawResponses, key: string, resortId: string): SourceItem[] {
  const { skislopes, skilifts } = report(raw, key, resortId);
  return ([['run', skislopes], ['lift', skilifts]] as const).flatMap(([kind, list]) => {
    if (!list?.items?.length) throw new Error(`${resortId}: no ${kind}s in the "${key}" response`);
    return list.items.map(({ name, open_status }): SourceItem => ({
      kind,
      source_name: name.trim(),
      status: open_status === 'open' || open_status === 'closed' ? open_status : 'unknown',
      raw_status: open_status,
    }));
  });
}

/** "28/12/2026 08:00" as "2026-12-28T08:00". */
export function pirineu365ChangedAt(raw: RawResponses, key: string, resortId: string): string | undefined {
  const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}:\d{2})$/.exec(report(raw, key, resortId).updated ?? '');
  return m ? `${m[3]}-${m[2]}-${m[1]}T${m[4]}` : undefined;
}

/** The adapter for a resort whose only source is its `pirineu365` report. */
export function pirineu365Adapter() {
  return {
    parse: (raw, config) => pirineu365Items(raw, 'pirineu365', config.id),
    sourceChangedAt: (raw, config) => pirineu365ChangedAt(raw, 'pirineu365', config.id),
  } satisfies StatusAdapter;
}
