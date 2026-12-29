import type { HoursPeriod, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, withStates } from '../_shared/japanese-pages.ts';

// Source: https://www.alpensia.com/ski/slope-now.do (Korean). The page shows a slope as open from its first to its last day,
// which are in a list in its script: { title: "알파 - 주간 - 오픈일", data: "2026-12-12" } is Alpha's first day in daytime,
// "종료일" the last. Slopes that aren't open yet keep last season's days. The daytime ones are read.

/** The page's names, and the same ones in English, which OpenStreetMap has. */
const SLOPES = { 알파: 'Alpha', 브라보: 'Bravo', 찰리: 'Charlie', 델타: 'Delta', 에코: 'Eco', 폭스트롯: 'Foxtrot' };
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function conditions(official: string | undefined): Map<string, string> {
  const text = /\$\.parseJSON\('(\[.*?\])'\)/.exec(official ?? '')?.[1];
  if (!text) throw new Error('alpensia: no list of slopes on the page');
  // It's JSON inside a JavaScript string, so its backslashes are doubled.
  const list = JSON.parse(text.replace(/\\\\/g, '\\')) as { ski700ConditionStatusTitle: string; ski700ConditionStatusData: string | null }[];
  return new Map(list.map((i) => [clean(i.ski700ConditionStatusTitle), clean(i.ski700ConditionStatusData ?? '')]));
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    if (!today) throw new Error('alpensia: needs the date at the resort');
    const data = conditions(raw.official);
    const items = Object.entries(SLOPES).map(([korean, name]): SourceItem => {
      const from = data.get(`${korean} - 주간 - 오픈일`) ?? '';
      const to = data.get(`${korean} - 주간 - 종료일`) ?? '';
      const raw_status = `${from}..${to}`;
      if (!DATE.test(from) || !DATE.test(to)) return { kind: 'run', source_name: name, status: 'unknown', raw_status };
      return { kind: 'run', source_name: name, status: from <= today && today <= to ? 'open' : 'closed', raw_status, basis: `by season dates, ${from} to ${to}` };
    });
    return withStates(items, 'alpensia: slopes');
  },

  /** "주간 (09:00 ~ 17:00) 슬라이딩 파크(눈썰매장) …": the first time is the slopes', the second the sledging hill's. */
  hours(raw): HoursPeriod[] {
    const m = /^주간 \((\d{2}:\d{2}) ~ (\d{2}:\d{2})\)/.exec(conditions(raw.official).get('구분 - 난이도 - 주간') ?? '');
    return m ? [{ opens: m[1], closes: m[2] }] : [];
  },
};

export default adapter;
