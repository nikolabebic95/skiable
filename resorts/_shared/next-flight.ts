// Next.js pages carry their data in self.__next_f.push([1,"..."]) scripts, strings that join up to one text (React's
// "flight" format). The row ids in it change between builds, so its data is found by the text around it.

/** The joined flight text of a page. */
export function flightText(html: string): string {
  return [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)].map((m) => JSON.parse(m[1]) as string).join('');
}

/** The JSON object or array right after the first `marker` in `text`; undefined when the marker or the value's end is missing. */
export function jsonAfter<T>(text: string, marker: string): T | undefined {
  const at = text.indexOf(marker);
  if (at < 0) return undefined;
  const rest = text.slice(at + marker.length);
  let depth = 0;
  for (const m of rest.matchAll(/"(?:[^"\\]|\\.)*"|[[\]{}]/g)) {
    if (m[0] === '{' || m[0] === '[') depth++;
    else if ((m[0] === '}' || m[0] === ']') && --depth === 0) return JSON.parse(rest.slice(0, m.index + 1)) as T;
  }
  return undefined;
}
