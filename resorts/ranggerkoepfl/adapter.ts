import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the JSON (from feratel) behind the resort's status page, https://www.rangger-koepfl.at/winter/status/
//   { ZULETZT_AKTUALISIERT: "29.12.2026 18:30", LIFTE: { LIFT: [item] }, PISTEN: { PISTE: [item] }, INFRASTRUKTUR: ... }
//   item: { NAME: "1 Prantnerabfahrt", TYPKRZ: "30_PI_18_EUROLEICHT", STATUS: "offen", STATUSWERT: "1" }
// Status mapping: "offen" -> open, "gesperrt / geschlossen" -> closed, anything else -> unknown
// The two ski routes have the numbers of the pistes 1 and 2, so theirs are "Route 1" and "Route 2".

interface Item {
  NAME?: string;
  TYPKRZ?: string;
  STATUS?: string;
}
interface Report {
  ZULETZT_AKTUALISIERT?: string;
  LIFTE?: { LIFT?: Item[] };
  PISTEN?: { PISTE?: Item[] };
}

const STATUS: Record<string, ItemStatus> = { offen: 'open', 'gesperrt / geschlossen': 'closed' };

function report(raw: Record<string, string>): Report {
  if (!raw.official) throw new Error('ranggerkoepfl: missing "official" response');
  return JSON.parse(raw.official) as Report;
}

const adapter: StatusAdapter = {
  parse(raw) {
    const { LIFTE, PISTEN } = report(raw);
    if (!LIFTE?.LIFT?.length || !PISTEN?.PISTE?.length) throw new Error('ranggerkoepfl: no lifts or pistes; format changed?');
    const read = (kind: SourceItem['kind']) => (it: Item): SourceItem => {
      const source_name = (it.NAME ?? '').trim();
      const number = kind === 'run' ? /^\d+/.exec(source_name)?.[0] : undefined;
      return {
        kind,
        source_name,
        ...(number ? { source_id: it.TYPKRZ?.endsWith('SKIROUTE') ? `Route ${number}` : number } : {}),
        status: STATUS[it.STATUS ?? ''] ?? 'unknown',
        raw_status: it.STATUS,
      };
    };
    return [...PISTEN.PISTE.map(read('run')), ...LIFTE.LIFT.map(read('lift'))];
  },
  sourceChangedAt(raw) {
    const m = /^(\d\d)\.(\d\d)\.(\d{4}) (\d\d:\d\d)$/.exec(report(raw).ZULETZT_AKTUALISIERT ?? '');
    return m ? `${m[3]}-${m[2]}-${m[1]}T${m[4]}` : undefined;
  },
};

export default adapter;
