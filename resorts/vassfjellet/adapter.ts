// Vassfjellet: the resort's home page (server-rendered). The menu says whether it's open today; a dialog lists the lifts and
// the runs, in two columns:
//   <div class="open-status">Åpent i dag: 09-17</div>
//   <div class="opsstat-modal__col"><h4>Heiser (5/8)</h4><ul><li>
//     <div class="opsstat-modal__name">Midt-expressen</div><div class="opsstat-modal__status open"></div></li>…
//   <div class="opsstat-modal__col"><h4>Løyper (5/12)</h4>…
//
// Status mapping: class "open" -> open, no such class -> closed. "Stengt" in the menu closes everything. Without hours or
// "Stengt" there, it isn't known whether the lists are about today, so everything is unknown. Only the wording of an open
// day has been seen (2026-12-28).
import * as cheerio from 'cheerio';
import type { ItemKind, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

const COLUMNS: { kind: ItemKind; heading: string }[] = [
  { kind: 'lift', heading: 'Heiser' },
  { kind: 'run', heading: 'Løyper' },
];

const clean = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim();

const page = (raw: RawResponses) => {
  if (!raw.official) throw new Error('vassfjellet: missing raw response "official"');
  return cheerio.load(raw.official);
};

const time = (s: string) => {
  const [h, m = '00'] = s.split(/[.:]/);
  return `${h.padStart(2, '0')}:${m}`;
};

function todayIn($: cheerio.CheerioAPI) {
  const text = clean($('.open-status').first().text());
  const range = /^Åpent i dag:? (\d{1,2}(?:[.:]\d{2})?) ?[-–] ?(\d{1,2}(?:[.:]\d{2})?)$/i.exec(text);
  return { hours: range && { opens: time(range[1]), closes: time(range[2]) }, closed: /\bstengt\b/i.test(text) };
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = page(raw);
    const today = todayIn($);
    return COLUMNS.flatMap(({ kind, heading }) => {
      const column = $('.opsstat-modal__col').filter((_, e) => clean($(e).find('h4').text()).startsWith(heading));
      const items = column.find('li').toArray().map((li): SourceItem => {
        const name = clean($(li).find('.opsstat-modal__name').text());
        const status = $(li).find('.opsstat-modal__status');
        if (!name || !status.length) throw new Error(`vassfjellet: a ${kind} without a name or status`);
        const open = status.hasClass('open');
        return {
          kind,
          source_name: name,
          raw_status: open ? 'open' : '',
          ...(today.closed
            ? { status: 'closed', basis: 'the resort is closed today' }
            : today.hours
              ? { status: open ? 'open' : 'closed' }
              : { status: 'unknown', basis: "the resort doesn't say whether it's open today" }),
        };
      });
      if (!items.length) throw new Error(`vassfjellet: no ${kind}s on the page`);
      return items;
    });
  },
  hours(raw, _config, today) {
    const { hours, closed } = todayIn(page(raw));
    return hours && !closed ? [{ ...hours, from: today, to: today }] : [];
  },
};

export default adapter;
