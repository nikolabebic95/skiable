import { load } from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { Hours, ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.yongpyong.co.kr/kor/skiNboard/slope/openStatusBoard.do: a table of slopes and one of lifts, each
// with a mark for the day (주간) and one for the night (야간). The states are the day's; night skiing is only a note.
// The heading has a date, but the page gives today's whatever day it's asked for, so it isn't used as an update time.

const TABLES = { run: '#slopeStatus', lift: '#liftStatus' } as const;

const clean = (s: string) => s.normalize('NFKC').replace(/\s+/g, ' ').trim();

const hoursOf = (s: string | undefined): Hours | undefined => parseTimeRange(s?.replace('~', '-'));

function stateOf(mark: string | undefined): ItemStatus {
  if (mark === 'OPEN') return 'open';
  if (mark === 'CLOSE') return 'closed';
  return 'unknown';
}

function read($: ReturnType<typeof load>, kind: ItemKind): SourceItem[] {
  const table = $(TABLES[kind]).closest('table');
  const [day, night] = table.find('thead th').toArray().map((th) => hoursOf(clean($(th).text()))).filter((h) => h !== undefined);
  let sector = '';
  const items = $(TABLES[kind])
    .find('tr')
    .toArray()
    .flatMap((tr): SourceItem[] => {
      sector = clean($(tr).find('th').text()) || sector;
      const [name, byDay, byNight] = $(tr).find('td').toArray().map((td) => clean($(td).text()));
      if (!name) return [];
      const status = stateOf(byDay);
      const note = night && stateOf(byNight) === 'open' ? `night skiing ${night.opens}–${night.closes}` : undefined;
      return [
        {
          kind,
          // "골드(6인승)": without the number of seats
          source_name: name.replace(/\(\d+인승\)$/, ''),
          status,
          raw_status: `${byDay} / ${byNight}`,
          sector,
          ...(day && status === 'open' ? { hours: { ...day, ...(note ? { note } : {}) } } : {}),
        },
      ];
    });
  if (!items.some((i) => i.status !== 'unknown')) throw new Error(`yongpyong: no ${kind} with a known state on the page`);
  return items;
}

const adapter = {
  parse(raw, _config, _failed, today) {
    if (!raw.official) throw new Error('yongpyong: missing "official" response');
    const $ = load(raw.official);
    const items = [...read($, 'run'), ...read($, 'lift')];
    const date = /\d{4}-\d{2}-\d{2}/.exec($('h4.sectionTit').text())?.[0];
    if (!today || date === today) return items;
    return items.map(({ hours: _, ...i }) => ({ ...i, status: 'unknown' as const, basis: `the page is about ${date ?? 'an unknown day'}` }));
  },
} satisfies StatusAdapter;

export default adapter as StatusAdapter;
