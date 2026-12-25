import type { Hours, ItemKind, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTime } from '../../scripts/lib/hours.ts';

// Open Data Hub (opendatahub.com, South Tyrol's public open-data platform) republishes Dolomiti Superski's lift and
// slope lists for all its valleys as open data: CC0, no key, https://docs.opendatahub.com/licensing/.
// dolomitisuperski.com itself is Cloudflare-blocked for our user agent.
//
// It allows 10 anonymous requests per IP address and path, so all resorts share one for the whole list: use exactly the
// same `url` in every resort.yaml, and pick the resort's items with `where`, by region (Mapping.dss.regionId: 1 = Cortina,
// 6 = Arabba / Marmolada, 7-12 = the other valleys) and, where a region holds separate ski areas, sector (skiresort_rid).
// `fixture_url` has the same filter as a `rawfilter`, which keeps the fixtures small.
// With `fields`, the keys of an item are flat ("Detail.en.Title").
//   SyncSourceInterface  dssliftbase (lift), dssslopebase (run), dsssnowparkbase (skipped)
//   IsOpen               Dolomiti Superski's state for today, not a season flag: the importer copies its `state`
//                        (github.com/noi-techpark/opendatahub-collectors, transformers/dss-*-data)
//   Active               false once Dolomiti Superski has dropped the item from its list
//   Mapping.dss          onlyForExport "true" = links that aren't on the official slope list; skiresort_rid = sector
// The import seems to run about every two hours, so a change can take that long to show up.

interface DssItem {
  Id: string;
  IsOpen?: boolean;
  Active?: boolean;
  Number?: string | null;
  'Detail.en.Title'?: string | null;
  'Detail.it.Title'?: string | null;
  'Mapping.dss'?: { regionId?: string; skiresort_rid?: string; onlyForExport?: string } | null;
  '_Meta.LastUpdate'?: string | null;
  OperationSchedule?: { Start?: string; Stop?: string; OperationScheduleTime?: { Start?: string; End?: string }[] | null }[] | null;
  SyncSourceInterface?: string;
}

const KINDS: Record<string, ItemKind> = { dssliftbase: 'lift', dssslopebase: 'run' };

const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

/** Values that occur more than once, ignoring case. */
function repeated(values: string[]): (v: string) => boolean {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v.toLowerCase(), (counts.get(v.toLowerCase()) ?? 0) + 1);
  return (v) => counts.get(v.toLowerCase())! > 1;
}

function hoursOn(item: DssItem, date: string): Hours | undefined {
  const season = item.OperationSchedule?.find((s) => s.Start && s.Stop && s.Start.slice(0, 10) <= date && date <= s.Stop.slice(0, 10));
  const time = season?.OperationScheduleTime?.[0];
  const opens = parseTime(time?.Start?.slice(0, 5));
  const closes = parseTime(time?.End?.slice(0, 5));
  return opens && closes && opens < closes ? { opens, closes } : undefined;
}

export interface DssOptions {
  /** Which items to return. */
  kinds: ItemKind[];
  /** Whether an item in this region and sector is the resort's. Default: all are. */
  where?: (region: string | undefined, sector: string | undefined) => boolean;
  /** Sector names by Mapping.dss.skiresort_rid. */
  sectors: Record<string, string>;
  /** Publish the official numbers as source_id, for resorts where OpenStreetMap's refs carry them. */
  matchByNumber?: boolean;
}

/** The resort's lifts and/or runs; throws (prefixed with resortId) if the response is incomplete or has none of a kind. */
export function parseDss(json: string | undefined, resortId: string, { kinds, where = () => true, sectors, matchByNumber }: DssOptions): SourceItem[] {
  if (!json) throw new Error(`${resortId}: missing Open Data Hub response`);
  const { Items: all, TotalResults: total } = JSON.parse(json) as { Items?: DssItem[]; TotalResults?: number };
  if (!Array.isArray(all) || all.length !== total) {
    throw new Error(`${resortId}: Open Data Hub returned ${all?.length ?? 'no'} of ${total ?? '?'} items; raise pagesize?`);
  }
  // Which season's hours apply; the newest change in the data stands in for today, as parsing has no clock.
  const date = all.map((i) => i['_Meta.LastUpdate'] ?? '').sort().at(-1)?.slice(0, 10) ?? '';

  return kinds.flatMap((kind) => {
    const list = all.filter(
      (i) =>
        KINDS[i.SyncSourceInterface ?? ''] === kind &&
        i.Active !== false &&
        i['Mapping.dss']?.onlyForExport !== 'true' &&
        where(i['Mapping.dss']?.regionId, i['Mapping.dss']?.skiresort_rid),
    );
    if (!list.length) throw new Error(`${resortId}: Open Data Hub returned no ${kind}s`);
    // Some English titles repeat a neighbour's name where the Italian one is right (no. 45 is "Stries", like no. 44,
    // but "Skiweg Rumerlo" in Italian).
    const english = list.map((i) => clean(i['Detail.en.Title']) || clean(i['Detail.it.Title']));
    const sameEnglish = repeated(english);
    const names = list.map((i, n) => (sameEnglish(english[n]) && clean(i['Detail.it.Title'])) || english[n]);
    const numbers = list.map((i) => clean(i.Number));
    const sameName = repeated(names);
    const sameNumber = repeated(numbers);

    const ids = list.map((i, n) => {
      const sector = sectors[i['Mapping.dss']?.skiresort_rid ?? ''];
      if (matchByNumber && numbers[n]) return sameNumber(numbers[n]) ? `${numbers[n]} ${names[n]}` : numbers[n];
      return sameName(names[n]) ? [numbers[n], names[n], sector && `(${sector})`].filter(Boolean).join(' ') : '';
    });
    const sameId = repeated(ids);

    return list.map((i, n): SourceItem => {
      const name = names[n];
      const number = numbers[n];
      const sector = sectors[i['Mapping.dss']?.skiresort_rid ?? ''];
      // Two parts of one run can share number and name (San Martino's no. 22); Dolomiti Superski's own id tells them apart.
      const id = ids[n] && sameId(ids[n]) ? `${ids[n]} (${i.Id.split('_').at(-1)})` : ids[n];
      const hours = kind === 'lift' ? hoursOn(i, date) : undefined;
      return {
        kind,
        source_name: name,
        ...(id ? { source_id: id } : {}),
        status: typeof i.IsOpen === 'boolean' ? (i.IsOpen ? 'open' : 'closed') : 'unknown',
        raw_status: `${number ? `no. ${number}; ` : ''}IsOpen ${i.IsOpen}; ${i.Id}`,
        ...(sector ? { sector } : {}),
        ...(hours ? { hours } : {}),
      };
    });
  });
}

/** The newest change to any item of any valley: the import has stopped when this gets old. */
export function dssUpdatedAt(json: string | undefined): string | undefined {
  const { Items } = JSON.parse(json ?? '{}') as { Items?: DssItem[] };
  return Items?.map((i) => i['_Meta.LastUpdate'] ?? '').sort().at(-1) || undefined;
}

/** The adapter for a resort whose `dss` source has both its runs and its lifts, matched by their official numbers. */
export function dssAdapter(options: Pick<DssOptions, 'where' | 'sectors'>): StatusAdapter {
  return {
    parse: (raw, config) => parseDss(raw.dss, config.id, { ...options, kinds: ['run', 'lift'], matchByNumber: true }),
    sourceChangedAt: (raw) => dssUpdatedAt(raw.dss),
  };
}
