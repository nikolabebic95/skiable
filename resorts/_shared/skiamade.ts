import * as cheerio from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { Hours, ItemStatus } from '../../scripts/lib/types.ts';

// Shared parser for the facilities pages on skiamade.com, one per ski area and kind:
//   /en/ski-areas/<region>/<area>/facilities?facility-switch=lifts|slopes&ajax=1
// With "X-Requested-With: XMLHttpRequest" the answer is JSON, {"success": true, "html": "<table>..."}, with a <tbody>
// per lift or slope. Its cells are told apart by their `headers` attribute, and the state and the type by a legend id:
//   legend-state-opened -> open, legend-state-closed -> closed, anything else (e.g. "preparation") -> unknown

export interface SkiAmadeFacility {
  /** Some rows have no name: then the slope's number, or a lift's elevations ("1535-1865"). */
  name: string;
  /** Legend id: "easy", "medium", "hard", "route-easy" for runs; "rennstrecke", "snowpark", "pistentouren", ... for the rest. */
  type: string;
  status: ItemStatus;
  raw_status: string;
  hours?: Hours;
}

const RUN_TYPES = /^(?:easy|medium|hard|route-.+)$/;

export const isRun = (f: SkiAmadeFacility) => RUN_TYPES.test(f.type);

export function parseSkiAmade(raw: string | undefined, what: string): SkiAmadeFacility[] {
  if (!raw) throw new Error(`${what}: missing response`);
  const $ = cheerio.load((JSON.parse(raw) as { html?: string }).html ?? '');
  const out: SkiAmadeFacility[] = [];
  $('tbody').each((_, body) => {
    const cell = (name: string) => $(body).find(`[headers="slope-facility-${name}"]`).first();
    const legend = (el: ReturnType<typeof cell>, prefix: string) => (el.attr('aria-describedby') ?? '').replace(prefix, '');
    const text = (name: string) => cell(name).text().replace(/\s+/g, ' ').trim();
    const name = text('name') || text('number') || [text('vally'), text('mountain')].filter(Boolean).join('-');
    if (!name) return;
    const raw_status = legend($(body).find('[aria-describedby^="legend-state-"]').first(), 'legend-state-');
    const status: ItemStatus = raw_status === 'opened' ? 'open' : raw_status === 'closed' ? 'closed' : 'unknown';
    const hours = status === 'open' ? parseTimeRange(cell('uptime').text()) : undefined;
    const type = legend(cell('type').find('[aria-describedby]').first(), 'legend-');
    out.push({ name, type, status, raw_status, ...(hours ? { hours } : {}) });
  });
  if (!out.length) throw new Error(`${what}: nothing listed; page changed?`);
  return out;
}
