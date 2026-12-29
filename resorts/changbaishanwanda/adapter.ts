import { load } from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

const STATES: Record<string, ItemStatus> = { '1': 'open', '0': 'closed' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * The lift table has a column per lift and the hours in its second row; the run tables have a row per run. `data-open` is
 * what the page's own trail map goes by. The counts at the top of the page are typed in separately and don't agree with it.
 */
export default {
  parse({ official }) {
    const $ = load(official ?? '');
    const items: SourceItem[] = [];
    const add = (icon: ReturnType<typeof $>, kind: ItemKind, hoursText: string) => {
      const code = icon.attr('data-num') ?? '';
      const raw = icon.attr('data-open') ?? '';
      const status = STATES[raw] ?? 'unknown';
      // Closed ones keep hours of an earlier day.
      const hours = status === 'open' ? parseTimeRange(clean(hoursText).replace(/\s*[—–-]+\s*/, '-')) : undefined;
      items.push({
        kind,
        source_name: clean(icon.parent().text()),
        // The others have an internal name in pinyin.
        ...(/^[A-Z]{1,2}\d?$/.test(code) ? { source_id: code } : {}),
        status,
        raw_status: raw,
        ...(hours ? { hours } : {}),
      });
    };

    const [lifts, liftHours] = $('.lcjxckfqk-table.width-left tr').toArray().map((tr) => $(tr).children('td'));
    lifts?.each((i, td) => {
      const icon = $(td).find('.icon[data-num]');
      if (icon.length) add(icon, 'lift', liftHours?.eq(i).text() ?? '');
    });
    $('.lcjxckfqk-table .scroll-table tr').each((_, tr) => {
      const icon = $(tr).find('.icon[data-num]');
      // A second row for G1, which the trail map doesn't have.
      if (!icon.length || icon.attr('data-num') === 'dajiangjun') return;
      // Magic carpets are listed with the beginner runs.
      add(icon, icon.parent().text().includes('魔毯') ? 'lift' : 'run', $(tr).children('td').eq(1).text());
    });

    for (const kind of ['lift', 'run'] as const) {
      if (!items.some((i) => i.kind === kind && i.status !== 'unknown')) throw new Error(`Changbaishan Wanda: no ${kind}s with a known state on the page`);
    }
    return items;
  },
} satisfies StatusAdapter;
