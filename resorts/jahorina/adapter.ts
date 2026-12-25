import * as cheerio from 'cheerio';
import type { Hours, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: https://www.oc-jahorina.com/ski-info/ (UTF-8, WordPress plugin "oc-jahorina-dnevni-info"), fetched with
// Accept-Language: sr so it isn't redirected to the English page /en/ski-info/.
// The page has cards (div.oc-dsi-card--<kind>) each with an <h3> title and a list of li.oc-dsi-item:
// "Žičare" (lifts), "Staze" (runs, "Staza 1a – Poljice"), plus ski kindergartens, snowboard park,
// ski bike and sledding. Only lifts and runs are used.
//
// Status mapping (class on li.oc-dsi-item; pill text is kept as raw_status):
//   oc-dsi-on  ("Radi" / "Otvorena") -> open
//   oc-dsi-off ("Ne radi" / "Zatvorena") -> closed
//   neither -> unknown
//
// Hours: each card header has span.oc-dsi-card-hours ("09:00–16:00"); the lift card's hours are the resort's.

const CYR_TO_LAT: Record<string, string> = { а: 'a', б: 'b', в: 'v', ц: 'c', д: 'd', е: 'e', ф: 'f' };

function clean(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function mapStatus(classes: string): ItemStatus {
  const c = classes.split(/\s+/);
  if (c.includes('oc-dsi-on')) return 'open';
  if (c.includes('oc-dsi-off')) return 'closed';
  return 'unknown';
}

/** "1a" -> "1a", "5а" (Cyrillic а) -> "5a". */
function normalizeRunId(raw: string): string {
  return raw.toLowerCase().replace(/[а-яё]/g, (c) => CYR_TO_LAT[c] ?? c);
}

function items($: cheerio.CheerioAPI, card: string) {
  const el = $(`.oc-dsi-card--${card}`).first();
  if (!el.length) throw new Error(`jahorina: card "${card}" not found`);
  return el.find('li.oc-dsi-item').toArray().map((li) => {
    const $li = $(li);
    const nameEl = $li.find('.oc-dsi-item-name').clone();
    nameEl.find('.oc-dsi-sr-only').remove(); // "(plava staza)" difficulty label
    return {
      name: clean(nameEl.text()),
      status: mapStatus($li.attr('class') ?? ''),
      raw: clean($li.find('.oc-dsi-status-pill').text()),
    };
  });
}

function cardHours($: cheerio.CheerioAPI, card: string): Hours | undefined {
  return parseTimeRange($(`.oc-dsi-card--${card} .oc-dsi-card-hours`).first().text());
}

const adapter: StatusAdapter = {
  hours(raw) {
    const h = raw.skiinfo ? cardHours(cheerio.load(raw.skiinfo), 'zicare') : undefined;
    return h ? [h] : [];
  },
  parse(raw) {
    const html = raw.skiinfo;
    if (!html) throw new Error('jahorina: missing raw response "skiinfo"');
    const $ = cheerio.load(html);
    const out: SourceItem[] = [];
    const liftHours = cardHours($, 'zicare');
    const runHours = cardHours($, 'staze');
    const withLift = liftHours ? { hours: liftHours } : {};
    const withRun = runHours ? { hours: runHours } : {};

    for (const it of items($, 'zicare')) {
      if (!it.name) continue;
      out.push({ kind: 'lift', source_name: it.name, status: it.status, raw_status: it.raw, ...withLift });
    }

    for (const it of items($, 'staze')) {
      // "Staza 1a – Poljice" (or "Slope 1a – Poljice" on the English page) -> id "1a", name "Poljice"
      const m = /^(?:Staza|Slope)\s+(\d+\s*[a-zа-я]?)\s*[–—-]\s*(.+)$/i.exec(it.name);
      if (!m) {
        if (it.name) out.push({ kind: 'run', source_name: it.name, status: it.status, raw_status: it.raw, ...withRun });
        continue;
      }
      const name = m[2];
      out.push({ kind: 'run', source_name: name, source_id: normalizeRunId(m[1].replace(/\s+/g, '')), status: it.status, raw_status: it.raw, sector: name, ...withRun });
    }

    const lifts = out.filter((i) => i.kind === 'lift').length;
    const runs = out.length - lifts;
    if (lifts === 0 || runs === 0) {
      throw new Error(`jahorina: unrecognised page structure (parsed ${lifts} lifts, ${runs} runs)`);
    }
    return out;
  },
  sourceChangedAt(raw) {
    const seconds = /data-timestamp="(\d+)"/.exec(raw.skiinfo ?? '')?.[1];
    return seconds && new Date(Number(seconds) * 1000).toISOString();
  },
};

export default adapter;
