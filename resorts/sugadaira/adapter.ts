import { load } from 'cheerio';
import type { ItemKind, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://sugadaira-snowresort.com/condition/ (Japanese): one tab per area, with a table of lifts (number, name,
// state) and tables of courses (number, name, level, state) under the name of their slope. Lifts and courses are
// numbered separately. The page doesn't say when it was updated, and leaves the day's states on overnight.

const STATES: Record<string, State> = {
  '○': { status: 'open' },
  '△': { status: 'open', basis: 'partly open' },
  '×': { status: 'closed' },
};

const AREAS: Record<string, string> = { パインビークエリア: 'Pine Beak', 太郎エリア: 'Taro', ダボスエリア: 'Davos' };

const hiragana = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('sugadaira: missing "official" response');
    const $ = load(raw.official);
    const areas = $('ul.tab-links li')
      .toArray()
      .map((li) => clean($(li).text()).replace(/ /g, ''));
    const items = $('.tab-content > .tab')
      .toArray()
      .flatMap((tab, t): SourceItem[] => {
        const list: SourceItem[] = [];
        // "ツバクロエリア | 貸切のため一般滑走は出来ません": hired by a group and closed to everyone else, while its
        // own lifts and courses, called "つばくろ…", still show ○.
        const reserved: string[] = [];
        let slope = '';
        for (const el of $(tab).find('h4, tr').toArray()) {
          if (el.tagName === 'h4') {
            slope = clean($(el).text());
            continue;
          }
          const number = clean($(el).children('th.num').text());
          const cells = $(el).children('td');
          if (!number) {
            const area = clean($(el).children('th').first().text()).replace(/(エリア|ゲレンデ)$/, '');
            if (area && /貸切.*一般滑走は(出来|でき)ません/.test(clean(cells.text()))) reserved.push(hiragana(area));
            continue;
          }
          const kind: ItemKind = cells.length > 1 ? 'run' : 'lift';
          const name = clean($(el).children('th.title').text());
          const text = clean(cells.last().text());
          list.push({
            kind,
            source_id: number,
            // Five courses are only called "advanced", "beginner 1" and so on.
            source_name: kind === 'run' && /^(初級|中級|上級)/.test(name) ? `${slope.replace(/ゲレンデ$/, '')} ${name}` : name,
            ...(areas[t] ? { sector: AREAS[areas[t]] ?? areas[t] } : {}),
            ...(STATES[text] ?? { status: 'unknown' }),
            raw_status: text,
          });
        }
        return list.map((i) => (i.status === 'open' && reserved.some((r) => hiragana(i.source_name).startsWith(r)) ? { ...i, status: 'closed', basis: 'reserved for a group' } : i));
      });
    return (['lift', 'run'] as const).flatMap((kind) => withStates(items.filter((i) => i.kind === kind), `sugadaira: ${kind}s`));
  },
};

export default adapter;
