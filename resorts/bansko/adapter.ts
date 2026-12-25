import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the "Ski lifts" and "Ski slopes" lists on banskoski.com. Each row is a name and an icon:
//   open.png -> open, close.png -> closed, anything else -> unknown
// A slope's own icon is its piste number (/uploads/icons/12.png).

const ICONS: Record<string, ItemStatus> = { 'open.png': 'open', 'close.png': 'closed' };

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.status) throw new Error('bansko: missing "status" response');
    const $ = cheerio.load(raw.status);
    const read = (heading: string, kind: ItemKind): SourceItem[] => {
      const rows = $('h3').filter((_, el) => $(el).text().trim() === heading).first().parent().find('.row.nospace').toArray();
      const items = rows.flatMap((el): SourceItem[] => {
        const source_name = $(el).find('.title').text().replace(/\s+/g, ' ').trim();
        const icon = $(el).find('.status img').attr('src')?.split('/').pop() ?? '';
        const number = /\/(\d+[a-z]?)\.png$/.exec($(el).find('.image img').attr('src') ?? '')?.[1];
        if (!source_name) return [];
        return [{ kind, source_name, ...(kind === 'run' && number ? { source_id: number } : {}), status: ICONS[icon] ?? 'unknown', raw_status: icon }];
      });
      if (!items.length) throw new Error(`bansko: no rows under "${heading}"`);
      return items;
    };
    return [...read('Ski slopes', 'run'), ...read('Ski lifts', 'lift')];
  },
};

export default adapter;
