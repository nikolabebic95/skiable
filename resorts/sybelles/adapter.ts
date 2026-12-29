import { lumiplayAdapter } from '../_shared/lumiplay.ts';
import type { StatusAdapter } from '../../scripts/lib/types.ts';

const lumiplay = lumiplayAdapter();

// Les Sybelles leaves a run OPEN and only says in a short message that part of it is closed or that it's kept for races.
const PARTLY = /part only|en partie|partiel|partie (haute|basse)|uniquement le (haut|bas)|(haut|bas) ferm[ée]|[àa] partir de/i;
const RACE = /r[ée]serv[ée]e?.*comp[ée]tition/i;

interface States {
  items: { openingStatus?: string; message?: { content?: string } }[];
}

export default {
  parse(raw, config) {
    if (!raw.lumiplay) return lumiplay.parse(raw, config);
    const states = JSON.parse(raw.lumiplay) as States;
    const items = states.items.map((item) => {
      const message = item.message?.content ?? '';
      if (item.openingStatus !== 'OPEN') return item;
      if (RACE.test(message)) return { ...item, openingStatus: 'CLOSED_CONTEST' };
      return PARTLY.test(message) ? { ...item, openingStatus: 'OPEN_PARTIAL' } : item;
    });
    return lumiplay.parse({ ...raw, lumiplay: JSON.stringify({ ...states, items }) }, config);
  },
} satisfies StatusAdapter;
