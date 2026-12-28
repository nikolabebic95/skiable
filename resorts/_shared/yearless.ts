const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MS = 86_400_000;

/** For `sourceChangedAt`: a time given without its year (month 1-12) as local ISO 8601, in the latest year that doesn't put
 *  it in the future. A day ahead still counts as now, since the resort's clock isn't ours. */
export function inRecentYear(month: number, day: number, hour: number, minute: number, now = Date.now()): string {
  const at = (year: number) => Date.UTC(year, month - 1, day, hour, minute);
  const year = new Date(now + DAY_MS).getUTCFullYear();
  return new Date(at(year) > now + DAY_MS ? at(year - 1) : at(year)).toISOString().slice(0, 19);
}

/** `inRecentYear` for a time written like "Dec 28, 6:43am". */
export function withRecentYear(text: string, now = Date.now()): string | undefined {
  const m = /\b([A-Z][a-z]{2})[a-z]*\.? (\d{1,2}),? (\d{1,2}):(\d{2}) ?([ap])m\b/i.exec(text);
  const month = MONTHS.indexOf(m?.[1] ?? '');
  if (!m || month < 0) return undefined;
  const hour = (Number(m[3]) % 12) + (m[5].toLowerCase() === 'p' ? 12 : 0);
  return inRecentYear(month + 1, Number(m[2]), hour, Number(m[4]), now);
}
