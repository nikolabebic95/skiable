import type { SourceItem } from '../../scripts/lib/types.ts';

/**
 * For parts of a run or lift that share a line on the map. While any of them is open, the line shows open (indexByOsm takes the
 * most open state), and each part keeps its own. When none is and they disagree, all become unknown.
 */
export function settleSharedLine(parts: SourceItem[]): void {
  if (!parts.some((i) => i.status === 'open')) unknownWhenDifferent(parts);
}

/** For items that can't be told apart on the map, so nothing says which line a state belongs to. */
export function unknownWhenDifferent(items: SourceItem[]): void {
  if (new Set(items.map((i) => i.status)).size > 1) for (const i of items) i.status = 'unknown';
}
