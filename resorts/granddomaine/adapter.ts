import type { StatusAdapter } from '../../scripts/lib/types.ts';
import { lumiplayAdapter } from '../_shared/lumiplay.ts';

const lumiplay = lumiplayAdapter();

export default {
  parse(raw, config) {
    // The village gondola runs until late in the evening, which isn't the ski area's day.
    return lumiplay.parse(raw, config).map((item) => (item.source_name === 'TELEBOURG' ? { ...item, hours: undefined } : item));
  },
} satisfies StatusAdapter;
