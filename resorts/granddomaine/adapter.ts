import type { StatusAdapter } from '../../scripts/lib/types.ts';
import { lumiplayAdapter } from '../_shared/lumiplay.ts';

// Boardercross courses and parks that the map draws as runs.
const lumiplay = lumiplayAdapter({ alsoRuns: ['BOARDER DES PIRATES', 'BOARDER CHARMETTES', 'Rail Park', 'Waouland'] });

/** Runs that share a line in OpenStreetMap; both are unknown when they disagree. */
const NOT_SEPARATE = ["L'Emeraude", 'Variante Soleil'];

export default {
  parse(raw, config) {
    // The village gondola runs until late in the evening, which isn't the ski area's day.
    const items = lumiplay.parse(raw, config).map((item) => (item.source_name === 'TELEBOURG' ? { ...item, hours: undefined } : item));
    const shared = items.filter((i) => NOT_SEPARATE.includes(i.source_name));
    if (new Set(shared.map((i) => i.status)).size > 1) for (const i of shared) i.status = 'unknown';
    return items;
  },
} satisfies StatusAdapter;
