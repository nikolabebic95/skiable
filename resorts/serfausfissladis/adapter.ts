import { load } from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the tables on the "Skigebietsstatus" page of serfaus-fiss-ladis.at, in the HTML itself, one tab per kind:
//   #nav-lift   <td>…Geöffnet</td> <td>Almbahn</td> <td>Kabinenbahn</td> <td>8.45 - 16.00 Uhr</td> <td>extra</td>
//   #nav-slope  <td>…Geöffnet</td> <td>1 Ladisabfahrt</td> <td>Leicht</td> <td>extra</td>
//   #nav-kids   <td>…Geöffnet</td> <td>4 Bertas Home Run</td> <td>extra</td>
// Status is "Geöffnet", "Geschlossen" or "In Vorbereitung".
//
// Ids: runs have the number their name starts with; lifts and a few runs have none.
// The page has no time of its own (it says it is updated every five minutes).
//
// Left out: the underground railway in the village of Serfaus, which the page lists as a lift (the lift counter on the
// page doesn't count it), and what isn't a run in the kids' tab (parks, play areas, a race course).

const STATUS: Record<string, ItemStatus> = { geöffnet: 'open', geschlossen: 'closed', 'in vorbereitung': 'closed' };
const KIDS_RUN = /home run$|abfahrt|piste$/i;

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = load(raw.official ?? '');
    const table = (tab: string) => {
      const rows = $(`#${tab} tbody tr`).toArray().map((tr) =>
        $(tr).children('td').toArray().map((td) => $(td).text().replace(/\s+/g, ' ').trim()));
      if (!rows.length) throw new Error(`serfausfissladis: no rows in #${tab}; page format changed?`);
      return rows;
    };
    const item = (kind: SourceItem['kind'], state: string, name: string): SourceItem => {
      const number = kind === 'run' ? /^\d+[a-z]?(?= )/.exec(name)?.[0] : undefined;
      return {
        kind,
        source_name: name,
        ...(number ? { source_id: number } : {}),
        status: STATUS[state.toLowerCase()] ?? 'unknown',
        raw_status: state,
      };
    };
    return [
      ...table('nav-lift').filter(([, , type]) => type !== 'U-Bahn').map(([state, name, , uptime]) => {
        const hours = parseTimeRange(uptime);
        return { ...item('lift', state, name), ...(hours ? { hours } : {}) };
      }),
      ...table('nav-slope').map(([state, name]) => item('run', state, name)),
      ...table('nav-kids').filter(([, name]) => KIDS_RUN.test(name)).map(([state, name]) => item('run', state, name)),
    ];
  },
};

export default adapter;
