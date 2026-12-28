// Grand Tourmalet (La Mongie - Barèges): the snow report on n-py.com, a Next.js page. Its data is in the
// self.__next_f.push([1,"..."]) strings, which join up to rows of `<id>:<json>`; the ids change between builds. The row with
// poiTypeKey ALPINESKITRAILS lists the ski runs and the one with LIFTS the lifts. NORDICTRAILS and OTHERTRAILS (snowshoe,
// ski touring, sledging, snow park) are left out.
//
// Status mapping: OPEN -> open; CLOSED, OUT_OF_PERIOD ("Hors période") -> closed; DELAYED ("En attente") and IN_PREVISION
// ("En prévision"), not open yet -> closed; else unknown.
//
// "Dernière mise à jour" on the page moves every five minutes whether or not anything changed, so it isn't used as the time
// of the last change.
import type { ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

const STATUS: Record<string, { status: ItemStatus; basis?: string }> = {
  OPEN: { status: 'open' },
  CLOSED: { status: 'closed' },
  OUT_OF_PERIOD: { status: 'closed', basis: 'out of season' },
  DELAYED: { status: 'closed', basis: 'opening delayed' },
  IN_PREVISION: { status: 'closed', basis: 'planned to open' },
};
const LISTS: [string, SourceItem['kind']][] = [['ALPINESKITRAILS', 'run'], ['LIFTS', 'lift']];

interface Detail {
  name: string;
  sector?: string;
  status: string;
}

function pageRows(raw: RawResponses): string[] {
  if (!raw.official) throw new Error('grandtourmalet: missing raw response "official"');
  const chunks = [...raw.official.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)];
  return chunks.map((m) => JSON.parse(m[1]) as string).join('').split('\n');
}

function readList(rows: string[], key: string): Detail[] {
  const row = rows.find((r) => r.includes(`"poiTypeKey":"${key}"`));
  if (!row) throw new Error(`grandtourmalet: no ${key} on the page`);
  const [, , , props] = JSON.parse(row.slice(row.indexOf(':') + 1)) as [string, string, string, { detailsList?: Detail[] }];
  if (!props?.detailsList?.length) throw new Error(`grandtourmalet: ${key} is empty`);
  return props.detailsList;
}

const adapter: StatusAdapter = {
  parse(raw) {
    const rows = pageRows(raw);
    return LISTS.flatMap(([key, kind]) =>
      readList(rows, key).map((d): SourceItem => ({
        kind,
        source_name: d.name.trim(),
        ...(STATUS[d.status] ?? { status: 'unknown' }),
        raw_status: d.status,
        sector: d.sector,
      })),
    );
  },
};

export default adapter;
