import * as cheerio from 'cheerio';
import type { Hours, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the live dashboard, https://live.andermatt-sedrun-disentis.ch, with one server-rendered page of lifts ("anlagen")
// and one of pistes ("pisten") per area. One article.anlagen-overview-row per item. The pages don't say when they changed.
//
// Status mapping (class status-N, the dashboard's own codes): 2 "Offen" -> open, 1 "Geschlossen", 0 out of operation and
// 3 in preparation -> closed, anything else -> unknown. Lifts stay "Offen" in the evening; their hours say when they run.

const AREAS: Record<string, string> = {
  gemsstock: 'Gemsstock',
  'andermatt-oberalppass': 'Andermatt-Oberalppass',
  'oberalppass-dieni': 'Oberalppass-Dieni',
  sedrun: 'Sedrun',
  disentis: 'Disentis',
};
const STATUS: Record<string, ItemStatus> = { 2: 'open', 1: 'closed', 0: 'closed', 3: 'closed' };
const PAGES = [['anlagen', 'lift'], ['pisten', 'run']] as const;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const adapter: StatusAdapter = {
  parse(raw) {
    return Object.entries(AREAS).flatMap(([area, sector]) =>
      PAGES.flatMap(([page, kind]) => {
        const key = `${page}-${area}`;
        if (!raw[key]) throw new Error(`andermatt: missing raw response "${key}"`);
        const $ = cheerio.load(raw[key]);
        const items = $('article.anlagen-overview-row').toArray().map((el): SourceItem => {
          const source_name = clean($(el).find('.anlagen-overview-title strong').first().text());
          const state = /\bstatus-(\d+)/.exec($(el).attr('class') ?? '')?.[1] ?? '';
          const number = /^\d+[a-z]?(?= )/.exec(source_name)?.[0];
          const [opens, closes] = $(el).find('.anlagen-overview-time strong').toArray().map((e) => clean($(e).text()));
          const timed = kind === 'lift' && [opens, closes].every((t) => /^\d\d:\d\d$/.test(t ?? ''));
          const hours: Hours | undefined = timed ? { opens, closes } : undefined;
          return {
            kind,
            source_name,
            ...(number ? { source_id: number } : {}),
            status: STATUS[state] ?? 'unknown',
            raw_status: clean($(el).find('.status-label').text()) || state,
            sector,
            ...(hours ? { hours } : {}),
          };
        });
        if (!items.length || items.some((i) => !i.source_name)) throw new Error(`andermatt: unrecognised page structure in "${key}"`);
        return items;
      }),
    );
  },
};

export default adapter;
