import { load } from 'cheerio';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the slope page on the resort's website, with a box per slope ("3A-rinne") and lift ("1-hissi"). A closed one says
// "Suljettu", or "Lumetuksessa" while snow is being made. The sledging hill has no number and is left out.

const text = (s: string) => s.replace(/\s+/g, ' ').trim();

function statusOf(state: string): SourceItem['status'] {
  if (/^avoinna/i.test(state)) return 'open';
  return /^(suljettu|lumetuksessa)/i.test(state) ? 'closed' : 'unknown';
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = load(raw.rinteet);
    const items = $('section.elementor-inner-section').get().flatMap((box): SourceItem[] => {
      const name = text($(box).find('h3.elementor-icon-box-title').first().text());
      const m = /^(\d+[A-Z]?)-(rinne|hissi)/i.exec(name);
      if (!m) return [];
      const state = text($(box).find('.elementor-widget-text-editor').first().text());
      return [{ kind: m[2].toLowerCase() === 'rinne' ? 'run' : 'lift', source_name: name, source_id: m[1], status: statusOf(state), raw_status: state }];
    });
    for (const kind of ['run', 'lift']) if (!items.some((i) => i.kind === kind)) throw new Error(`riihivuori: no ${kind}s on the page`);
    return items;
  },
};

export default adapter;
