import * as cheerio from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the lift and piste status page on hochkoenig.at. Every area (heading "Maria Alm", "Dienten", ...) has a
// <mski-core-liftstate> and a <mski-core-piststate> element, with its list as JSON inside:
//   {"items": [{"title": "10 Familienabfahrt Aberg", "type": "easy-piste", "state": "1", "openinghours": ...}]}
//
// Status mapping (state): 1 -> open, 2 -> closed (the page's own script shows it so), anything else -> unknown.
//
// Ids: the piste number that leads the title. A number used for several runs (Mühlbach has three 1s, Hochkeil another)
// can't tell them apart, so those runs keep it in the name and have no id.
//
// "Aufstiegsspur ..." entries are uphill tracks for ski touring, not runs, and are skipped.

interface Item {
  title: string;
  state?: string;
  openinghours?: string;
}

const STATUS: Record<string, ItemStatus> = { '1': 'open', '2': 'closed' };
const UPHILL = /^Aufstiegsspur/;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const numberOf = (title: string) => /^(\d+[a-z]?) \S/.exec(title)?.[1];

function readLists($: cheerio.CheerioAPI, tag: string, kind: ItemKind): SourceItem[] {
  const listed = $(tag)
    .toArray()
    .flatMap((el) => {
      const json = $(el).find('script[type="application/json"]').first().text();
      const { items } = JSON.parse(json || '{}') as { items?: Item[] };
      if (!items) throw new Error(`hochkoenig: no items in <${tag}>; page changed?`);
      const sector = clean($(el).prevAll('h2, h3').first().text());
      return items.map((it) => ({ ...it, title: clean(it.title), sector })).filter((it) => !UPHILL.test(it.title));
    });
  if (!listed.length) throw new Error(`hochkoenig: no <${tag}> on the page; page changed?`);

  const uses = new Map<string | undefined, number>();
  for (const { title } of listed) uses.set(numberOf(title), (uses.get(numberOf(title)) ?? 0) + 1);

  return listed.map(({ title, state = '', openinghours, sector }) => {
    const number = kind === 'run' ? numberOf(title) : undefined;
    const id = number && uses.get(number) === 1 ? number : undefined;
    const status = STATUS[state] ?? 'unknown';
    const hours = status === 'open' ? parseTimeRange(openinghours) : undefined;
    return {
      kind,
      source_name: id ? title.slice(id.length + 1) : title,
      ...(id ? { source_id: id } : {}),
      status,
      raw_status: state,
      ...(sector ? { sector } : {}),
      ...(hours ? { hours } : {}),
    };
  });
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.status) throw new Error('hochkoenig: missing "status" response');
    // htmlparser2, as the default parser hides what is inside a <template>.
    const $ = cheerio.load(raw.status, { xml: { xmlMode: false } });
    return [...readLists($, 'mski-core-liftstate', 'lift'), ...readLists($, 'mski-core-piststate', 'run')];
  },
  // Each list has its own time; the oldest, as any of them can freeze.
  sourceChangedAt: (raw) =>
    [...(raw.status ?? '').matchAll(/Zuletzt aktualisiert am (\d{2})\.(\d{2})\.(\d{4}) (\d{2}:\d{2}:\d{2})/g)]
      .map(([, day, month, year, time]) => `${year}-${month}-${day}T${time}`)
      .sort()[0],
};

export default adapter;
