// Sierra Nevada's snow report as JSON, converted from XML: attributes start with "@", text is "#text".
//
// It holds two reports with the same layout: "Hoy", today's, and "Previsión", the forecast. Only today's is read.
// Lifts are the objects in remontes, with the state as text. Runs are the objects in pistas.paginas.pagina[].zona[],
// with the state in @estado; their stretches (aguila1, aguila2, ...) aren't read.
//
// States, by the report's own totals:
//   True      -> open
//   Parcial   -> open, as the report counts it
//   Prevision -> closed: expected to open
//   False     -> closed
//   anything else -> unknown
import type { ItemKind, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

interface Entry {
  '@nombre'?: string;
  '@estado'?: string;
  '#text'?: string;
}
type Group = Record<string, string | Entry>;
interface Report {
  /** Local date and time: "28/12/2026", "7:58:24". */
  general?: { fecha?: string; hora?: string };
  remontes: Group;
  pistas: { paginas: { pagina: OneOrMore<{ zona: OneOrMore<Group> }> } };
}
/** A list with one element may come as just the element, as is usual for JSON made from XML. */
type OneOrMore<T> = T | T[];

const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  True: { status: 'open' },
  Parcial: { status: 'open', basis: 'partly open' },
  Prevision: { status: 'closed', basis: 'expected to open' },
  False: { status: 'closed' },
};

function today(raw: RawResponses): Report {
  if (!raw.official) throw new Error('sierranevada: missing "official" response');
  const { Partes } = JSON.parse(raw.official) as { Partes?: { Name: string; Parte: { partenieve: Report } }[] };
  const report = Partes?.find((p) => p.Name === 'Hoy')?.Parte.partenieve;
  if (!report) throw new Error('sierranevada: no report for today in the "official" response');
  return report;
}

function read(kind: ItemKind, group: Group, sector?: string): SourceItem[] {
  return Object.values(group).flatMap((e) => {
    const name = typeof e === 'object' && e['@nombre']?.trim();
    if (!name) return [];
    const state = e['@estado'] ?? e['#text'] ?? '';
    return [{ kind, source_name: name, ...(STATES[state] ?? { status: 'unknown' }), raw_status: state, ...(sector ? { sector } : {}) }];
  });
}

export default {
  parse(raw) {
    const { remontes, pistas } = today(raw);
    const zones = [pistas.paginas.pagina].flat().flatMap((p) => p.zona);
    const items = [...read('lift', remontes), ...zones.flatMap((z) => read('run', z, String(z['@nombre'])))];
    for (const kind of ['lift', 'run']) {
      if (!items.some((i) => i.kind === kind && i.status !== 'unknown')) throw new Error(`sierranevada: no ${kind}s with a state in the "official" response`);
    }
    return items;
  },

  sourceChangedAt(raw) {
    const { fecha, hora } = today(raw).general ?? {};
    const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{1,2})(:\d{2}:\d{2})$/.exec(`${fecha} ${hora}`);
    return m ? `${m[3]}-${m[2]}-${m[1]}T${m[4].padStart(2, '0')}${m[5]}` : undefined;
  },
} satisfies StatusAdapter;
