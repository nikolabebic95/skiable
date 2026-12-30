// Finds resorts by part of a name, by a village or area they include (`search_names` in resort.yaml) or by country.
import type { ResortIndexEntry } from '../../scripts/lib/types.ts';

export interface ResortMatch<R> {
  resort: R;
  /** The search name it was found by, when its own name doesn't say why it's in the results. */
  via?: string;
}

type Searchable = Pick<ResortIndexEntry, 'name' | 'country' | 'search_names'>;

/** Letters that don't come apart into a base letter and an accent. */
const LETTERS: Record<string, string> = { ß: 'ss', ø: 'o', æ: 'ae', œ: 'oe', đ: 'd', ð: 'd', þ: 'th', ł: 'l', ı: 'i' };
/** How the same letters are written out where a keyboard lacks them: "Soelden", "Roeldal", "Aare" for Åre. */
const WRITTEN_OUT: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ø: 'oe', å: 'aa', đ: 'dj' };
const SAINT = new Set(['st', 'ste', 'saint', 'sainte', 'sankt']);

const splitWords = (text: string) => text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[ßøæœđðþłı]/g, (c) => LETTERS[c]);

/** The words of a text, each in every spelling it may be searched by. */
function words(text: string): string[][] {
  return splitWords(text.toLowerCase().normalize('NFC')).map((word) => {
    const spellings = new Set([plain(word), plain(word.replace(/[äöüøåđ]/g, (c) => WRITTEN_OUT[c]))]);
    if (SAINT.has(plain(word))) for (const s of SAINT) spellings.add(s);
    return [...spellings];
  });
}

/** Without spaces, so that "valdisere", "ski welt" and "alpe dhuez" match too. The two are the plain and the written-out spelling. */
const joined = (text: string[][]): string[] => [...new Set([text.map((w) => w[0]).join(''), text.map((w) => w[1] ?? w[0]).join('')])];

const some = (a: string[], b: string[], test: (a: string, b: string) => boolean) => a.some((x) => b.some((y) => test(x, y)));
const startsWith = (q: string, w: string) => w.startsWith(q);

/** Whether `w` starts with `q` apart from one wrong, missing, extra or swapped letter after the first two. */
function startsWithTypo(q: string, w: string): boolean {
  if (q.length < 5) return false;
  let i = 0;
  while (i < q.length && q[i] === w[i]) i++;
  // Typos that early turn short words into other names: "sochi" into "Schilthorn".
  if (i < 2) return false;
  return (
    w.slice(i + 1).startsWith(q.slice(i + 1)) ||
    w.slice(i + 1).startsWith(q.slice(i)) ||
    w.slice(i).startsWith(q.slice(i + 1)) ||
    (q[i] === w[i + 1] && q[i + 1] === w[i] && w.slice(i + 2).startsWith(q.slice(i + 2)))
  );
}

// Lower is better. A search name ranks one below the resort's own name matching equally well.
const EXACT = 0;
const START = 2;
const WORDS = 4;
const COUNTRY = 6;
const MIDDLE = 8;
const NONE = Infinity;

function rank(query: string[][], text: string[][], others: string[][], country: string[][], typos: boolean): number {
  const q = joined(query);
  const t = joined(text);
  if (some(q, t, (a, b) => a === b)) return EXACT;
  const all = [...text, ...others];
  const perWord = query.map((w) => {
    if (all.some((x) => some(w, x, typos ? startsWithTypo : startsWith))) return WORDS;
    if (country.some((c) => some(w, c, (a, b) => a === b || (a.length > 2 && b.startsWith(a))))) return COUNTRY;
    return !typos && all.some((x) => some(w, x, (a, b) => b.includes(a))) ? MIDDLE : NONE;
  });
  const worst = Math.max(...perWord);
  if (typos) return worst;
  if (some(q, t, startsWith)) return START;
  return worst === NONE && some(q, t, (a, b) => a.length > 2 && b.includes(a)) ? MIDDLE : worst;
}

const countryNames = new Intl.DisplayNames('en', { type: 'region' });
/** "CH/IT" is found by either code and by "Switzerland" or "Italy". */
const countryWords = (country: string) => words(country.split('/').map((c) => `${c} ${countryNames.of(c)}${c === 'US' ? ' USA' : ''}`).join(' '));

function search<R extends Searchable>(resorts: R[], query: string[][], typos: boolean): ResortMatch<R>[] {
  const found: { match: ResortMatch<R>; score: number }[] = [];
  for (const resort of resorts) {
    const name = words(resort.name);
    const country = countryWords(resort.country);
    let score = rank(query, name, [], country, typos);
    let via: string | undefined;
    for (const other of resort.search_names ?? []) {
      const r = rank(query, words(other), name, country, typos);
      // Not even an exact search name beats a resort whose own name starts with the query.
      const s = r === EXACT ? START + 1 : r + (r === START ? 2 : 1);
      if (s < score) [score, via] = [s, other];
    }
    if (score < NONE) found.push({ match: { resort, via }, score });
  }
  return found.sort((a, b) => a.score - b.score).map((f) => f.match);
}

/** The resorts that match everything typed, best first and otherwise in the order given. An empty query matches all. */
export function searchResorts<R extends Searchable>(resorts: R[], typed: string): ResortMatch<R>[] {
  const query = words(typed);
  if (!query.length) return typed.trim() ? [] : resorts.map((resort) => ({ resort }));
  const found = search(resorts, query, false);
  return found.length ? found : search(resorts, query, true);
}
