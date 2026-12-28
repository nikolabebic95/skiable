import { load } from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, withStates } from '../_shared/japanese-pages.ts';

// Source: https://www.togakusi.com/ski/course/ (Japanese): tables with the lifts, the parks, which aren't read, and the
// courses. A state is a class name, or for some courses a text: "◯非圧雪" (open, not groomed) or "一部オープン" (partly
// open). The page doesn't say when it was updated. The resort also has an Intermaps map with the same states, but that was
// two days behind when this was written, and it lacks two courses.

function stateOf(css: string, text: string): { status: ItemStatus; basis?: string } {
  if (text === '一部オープン') return { status: 'open', basis: 'partly open' };
  if (/\bis-open\b/.test(css) || text === '◯非圧雪') return { status: 'open' };
  if (/\bis-close\b/.test(css)) return { status: 'closed' };
  return { status: 'unknown' };
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('togakushi: missing "official" response');
    const $ = load(raw.official);
    const rows = (kind: ItemKind, list: string) =>
      $(`.p-course__statusList__item.${list} tr`)
        .toArray()
        .map((el): SourceItem => {
          const cell = $(el).children('td');
          const text = clean(cell.text());
          // "お仙水コース（初級者）", then the steepness and length
          const name = clean($(el).children('th').contents().not('.is-note').text()).replace(/\s*\(.*$/, '');
          return { kind, source_name: name, ...stateOf(cell.attr('class') ?? '', text), ...(text ? { raw_status: text } : {}) };
        });
    return [...withStates(rows('lift', '--lift'), 'togakushi: lifts'), ...withStates(rows('run', '--course'), 'togakushi: courses')];
  },
};

export default adapter;
