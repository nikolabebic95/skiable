import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { flightText, jsonAfter } from '../_shared/next-flight.ts';

// Source: https://www.ramundberget.se/en/information/lift-status-winter, a Next.js page. Its data has the arrays
// "lifts" and "pistes", each entry with a name and `open`. The page itself only shows the lifts by name.
// "Updated" on the page is the weather's time; nothing says when the states were changed.

interface Entry {
  name: string;
  open?: boolean | null;
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('ramundberget: missing raw response "official"');
    const text = flightText(raw.official);
    const data = text.slice(Math.max(0, text.indexOf('"lifts":[{')));
    const lifts = jsonAfter<Entry[]>(data, '"lifts":') ?? [];
    const runs = jsonAfter<Entry[]>(data, '"pistes":') ?? [];
    if (!lifts.length || !runs.length) {
      throw new Error(`ramundberget: unrecognised page structure (parsed ${lifts.length} lifts, ${runs.length} runs)`);
    }
    const item = (kind: SourceItem['kind']) => (e: Entry): SourceItem => ({
      kind,
      source_name: e.name.trim(),
      status: e.open === true ? 'open' : e.open === false ? 'closed' : 'unknown',
      raw_status: String(e.open),
    });
    return [...lifts.map(item('lift')), ...runs.map(item('run'))];
  },
};

export default adapter;
