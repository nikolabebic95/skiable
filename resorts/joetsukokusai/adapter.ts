import { load } from 'cheerio';
import type { Hours, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTime } from '../../scripts/lib/hours.ts';
import { clean, hoursOf } from '../_shared/japanese-pages.ts';

// Source: https://jkokusai.co.jp/ski/gelande/ (Japanese): per zone a list of the lifts that run and one of the courses
// that are open today, and a text that says how many there are of each. Nothing is said about the others, so those are
// only closed when the lists have as many as the text says and no name we don't know. From 17:00 the page is about the
// next day.

/** The Japanese name on the page and the course map -> [English name, zone]. */
const LIFTS: Record<string, [string, string]> = {
  リーゼン第2ロマンスリフト: ['Riesen No. 2', 'Mothers Zone'],
  ホテル前ロマンスリフト: ['Hotel-front Lift', 'Mothers Zone'],
  長峰第2ロマンスリフト: ['Nagamine No. 2', 'Mothers Zone'],
  長峰クワッドリフト: ['Nagamine Quad', 'Mothers Zone'],
  美奈第1トリプルリフト: ['Mina No. 1 Triple', 'Mothers Zone'],
  パノラマクワッドリフト: ['Panorama Quad', 'Panorama Zone'],
  パノラマ第2ロマンスリフト: ['Panorama No. 2', 'Panorama Zone'],
  パノラマ第3ロマンスリフト: ['Panorama No. 3', 'Panorama Zone'],
  パノラマ第4ロマンスリフト: ['Panorama No. 4', 'Panorama Zone'],
  大別当トリプルリフト: ['Obetou Triple', 'Active Zone'],
  大沢第1トリプルリフト: ['Osawa No. 1 Triple', 'Active Zone'],
  当間第1ロマンスリフト: ['Touma No. 1', 'Forest Zone'],
  当間第2ロマンスリフト: ['Touma No. 2', 'Forest Zone'],
  当間第3ロマンスリフト: ['Touma No. 3', 'Forest Zone'],
  当間第4クワッドリフト: ['Touma No. 4 Quad', 'Forest Zone'],
  当間第5ロマンスリフト: ['Touma No. 5', 'Forest Zone'],
  当間第6ロマンスリフト: ['Touma No. 6', 'Forest Zone'],
};

const COURSES: Record<string, [string, string]> = {
  リーゼンファミリー林間コース: ['Riesen Family Forest Course', 'Mothers Zone'],
  ホテル前ゲレンデ: ['Hotel-front Slope', 'Mothers Zone'],
  '長峰ゲレンデ 第1コース': ['Nagamine Course 1', 'Mothers Zone'],
  '長峰ゲレンデ 第2コース': ['Nagamine Course 2', 'Mothers Zone'],
  '長峰ゲレンデ 第3コース': ['Nagamine Course 3', 'Mothers Zone'],
  '美奈ゲレンデ 第1コース': ['Mina Course 1', 'Mothers Zone'],
  '美奈ゲレンデ 第2コース': ['Mina Course 2', 'Mothers Zone'],
  美奈ファミリー林間コース: ['Mina Family Forest Course', 'Mothers Zone'],
  'パノラマゲレンデ 第2コース': ['Panorama Course 2', 'Panorama Zone'],
  'パノラマゲレンデ 第3メインコース': ['Panorama Course 3 Main', 'Panorama Zone'],
  'パノラマゲレンデ 第3尾根コース': ['Panorama Course 3 Ridge', 'Panorama Zone'],
  パノラマクワッドメインコース: ['Panorama Quad Main Course', 'Panorama Zone'],
  パノラマファミリー林間コース: ['Panorama Family Forest Course', 'Panorama Zone'],
  大別当チャンピオンコース: ['Obetou Champion Course', 'Active Zone'],
  大別当迂回コース: ['Obetou Bypass', 'Active Zone'],
  大沢ジャイアントコース: ['Osawa Giant Course', 'Active Zone'],
  当間第1ゲレンデ: ['Touma Slope 1', 'Forest Zone'],
  当間第2ゲレンデ: ['Touma Slope 2', 'Forest Zone'],
  '当間第4ゲレンデ メインコース': ['Touma Slope 4 Main Course', 'Forest Zone'],
  '当間第4ゲレンデ 中央コース': ['Touma Slope 4 Centre Course', 'Forest Zone'],
  '当間第4ゲレンデ 迂回コース': ['Touma Slope 4 Bypass', 'Forest Zone'],
  当間第5ゲレンデ: ['Touma Slope 5', 'Forest Zone'],
};

/** The notes write "美奈第1コース" for "美奈ゲレンデ 第1コース", and OpenStreetMap "大別当チャンピオントリプルリフト" for "大別当トリプルリフト". */
const short = (name: string) => name.replace(/ゲレンデ|コース|リフト|\s/g, '').replace('チャンピオントリプル', 'トリプル');

function read(html: string) {
  const $ = load(html);
  $('noscript').remove(); // the icons, which would be read as text
  $('br').replaceWith('\n');
  $('.sec-gelande-today .text div').append('\n');
  const lines = [...$('.sec-gelande-today .text').text().split('\n'), ...$('.insec .text-area').text().split(/\n|(?=※)/)].map(clean).filter(Boolean);
  const list = (heading: string) =>
    $('.sec-zone .insec')
      .filter((_, el) => clean($(el).find('.sttl').first().text()) === heading)
      .toArray()
      .flatMap((el) => {
        const time = clean($(el).find('.time').first().text());
        return $(el).find('ul.list li').toArray().map((li) => ({ name: clean($(li).text()), time }));
      });
  const date = /(\d{4})\.(\d{1,2})\.(\d{1,2})/.exec($('.condition-box time').first().text());
  const plan = /≪(\d{1,2})月(\d{1,2})日/.exec(lines.join('\n'));
  const two = (s: string) => s.padStart(2, '0');
  return {
    lines,
    list,
    count: (what: RegExp) => Number(lines.map((l) => what.exec(l)?.[1]).find(Boolean)),
    date: date ? `${date[1]}-${two(date[2])}-${two(date[3])}` : undefined,
    planDay: plan ? `${two(plan[1])}-${two(plan[2])}` : undefined,
    hour: /\[(\d{1,2})時/.exec(clean($('.condition-box .date span').first().text()))?.[1],
  };
}

/** Until when a lift takes you up, from its line in the text ("(16:00まで)", "(上り最終乗車15:00、…)") or else its zone's
 *  hours. Those of the Mothers Zone include night skiing, for which only some lifts run, so they don't count. */
function liftHours(name: string, time: string, lines: string[]): Hours | undefined {
  const zone = hoursOf(time);
  if (!zone) return undefined;
  const line = lines.find((l) => l.startsWith(`${name}(`));
  const closes = parseTime(/最終乗車\s*(\d{1,2}:\d{2})|(\d{1,2}:\d{2})まで/.exec(line ?? '')?.[0].replace(/[^\d:]/g, ''));
  if (closes && closes > zone.opens) return { opens: zone.opens, closes };
  return zone.closes <= '17:00' ? zone : undefined;
}

const adapter: StatusAdapter = {
  sourceChangedAt(raw) {
    const { date, hour } = read(raw.official ?? '');
    return date && hour ? `${date}T${hour.padStart(2, '0')}:00:00` : undefined;
  },
  parse(raw, _config, _failed, today) {
    if (!raw.official) throw new Error('joetsukokusai: missing "official" response');
    const { lines, list, count, date, planDay } = read(raw.official);
    const lifts = list('運行リフト');
    const courses = list('滑走可能ゲレンデ');
    if (!date || !lifts.length || !courses.length) throw new Error('joetsukokusai: no date, lifts or courses on the page');
    const otherDay = !!today && (date !== today || (planDay !== undefined && planDay !== today.slice(5)));

    const items = (kind: SourceItem['kind'], listed: typeof lifts, known: Record<string, [string, string]>, stated: number): SourceItem[] => {
      const named = new Map(Object.keys(known).map((name) => [short(name), name]));
      const seen = new Map(listed.map(({ name, time }) => [named.get(short(name)) ?? name, time]));
      const complete = stated === listed.length && [...seen.keys()].every((name) => name in known);
      return [...new Set([...Object.keys(known), ...seen.keys()])].map((name): SourceItem => {
        const [source_name, sector] = known[name] ?? [name];
        const base = { kind, source_name, ...(sector ? { sector } : {}) };
        if (otherDay) return { ...base, status: 'unknown', basis: 'the list is for another day' };
        if (!seen.has(name)) return complete ? { ...base, status: 'closed', basis: "not on today's list" } : { ...base, status: 'unknown' };
        if (kind === 'lift') {
          const hours = liftHours(name, seen.get(name)!, lines);
          return { ...base, status: 'open', ...(hours ? { hours } : {}) };
        }
        const notes = lines.filter((l) => l.startsWith('※') && short(l).includes(short(name)));
        // The list isn't changed once such a course is open.
        if (notes.some((l) => /(準備|整備)後/.test(l))) return { ...base, status: 'unknown', basis: 'opens once prepared' };
        const from = notes.map((l) => /(\d{1,2})(?::(\d{2})より|時以降)/.exec(l)).find(Boolean);
        return { ...base, status: 'open', ...(from ? { basis: `from ${from[1]}:${from[2] ?? '00'}` } : {}) };
      });
    };
    return [...items('lift', lifts, LIFTS, count(/^■運行リフト\s*(\d+)本/)), ...items('run', courses, COURSES, count(/^■滑走(?:予定|可能)ゲレンデ\s*(\d+)コース/))];
  },
};

export default adapter;
