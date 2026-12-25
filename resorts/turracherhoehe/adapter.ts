import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { intermapsAdapter } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) behind the Turracher Höhe interactive map
// (https://winter.intermaps.com/turracher_hoehe, linked from https://www.turracherhoehe.at).
// From `slopes`, the night-skiing / night-tobogganing entries ("Nachtskilauf", "Nachtrodeln": an
// evening overlay on the Übungswiese slopes, not separate runs) and an unnamed placeholder ("new object by …") are dropped.
//
// Ids: runs start with their piste number ("14 Schafalmabfahrt"); a few connecting pistes have none. The feed
// gives number 6 to two different runs ("6 Übungswiesenabfahrt links" and "6 Schafkopfabfahrt"), so a number
// that appears on more than one run is not used as an id and those runs are keyed by name. Lifts have no numbers.

const PLACEHOLDER = /^new object\b/i;

const feed = intermapsAdapter({
  nonSki: /toboggan|rodel|sledding|coaster|cross-country|ski trails|loipe|hiking|winterwander|touring|fun ?park|funslope|night ski/i,
  skip: (title) => PLACEHOLDER.test(title),
});

function dropDuplicateIds(items: SourceItem[]): SourceItem[] {
  const counts = new Map<string, number>();
  for (const it of items) if (it.source_id) counts.set(it.source_id, (counts.get(it.source_id) ?? 0) + 1);
  return items.map((it) => {
    if (!it.source_id || counts.get(it.source_id) === 1) return it;
    const { source_id: _, ...rest } = it;
    return rest;
  });
}

const adapter: StatusAdapter = {
  ...feed,
  parse: (raw, config) => dropDuplicateIds(feed.parse(raw, config)),
};

export default adapter;
