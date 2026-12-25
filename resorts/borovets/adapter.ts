import * as cheerio from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the lifts and slopes status pages on borovets-bg.com. Each item is a .js-filter-box whose data-status is
//   open -> open, closed -> closed, mix (partly open) -> unknown: the site doesn't say which part
// Slope names start with the piste number ("19. Haramia"). Lift hours use a 12-hour clock without am/pm ("8:30 - 4:30").

const STATUS: Record<string, ItemStatus> = { open: 'open', closed: 'closed' };

function read(html: string | undefined, key: string, kind: ItemKind): SourceItem[] {
  if (!html) throw new Error(`borovets: missing "${key}" response`);
  const $ = cheerio.load(html);
  const items = $('.js-filter-box').toArray().flatMap((el): SourceItem[] => {
    const title = $(el).find('.accordion__button .status__name').first().text().replace(/\s+/g, ' ').trim();
    if (!title) return [];
    const raw_status = $(el).attr('data-status') ?? '';
    const item: SourceItem = { kind, source_name: title, status: STATUS[raw_status] ?? 'unknown', raw_status };
    if (kind === 'run') {
      const m = /^(\d+)\.\s*(.+)$/.exec(title);
      if (m) Object.assign(item, { source_id: m[1], source_name: m[2] });
    } else {
      const [opens, closes] = $(el).find('.accordion__button-worktime time').toArray().map((t) => $(t).text().trim());
      const hours = closes ? parseTimeRange(`${opens} am - ${closes} pm`) : undefined;
      if (hours) item.hours = hours;
    }
    return [item];
  });
  if (!items.length) throw new Error(`borovets: no items on the ${key} page`);
  return items;
}

const adapter: StatusAdapter = {
  parse: (raw) => [...read(raw.slopes, 'slopes', 'run'), ...read(raw.lifts, 'lifts', 'lift')],
};

export default adapter;
