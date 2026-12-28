import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { intermapsAdapter } from '../_shared/intermaps.ts';
import { facilities, facilityHours } from '../_shared/zugspitze-facilities.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts), plus today's lift hours and run 30 from zugspitze.de.
//
// Lift titles start with the letter on the piste map and sometimes the lift type ("A 6er Sesselbahn Sonnenkar"); both are
// dropped. The cogwheel train ("Zahnradbahn") gets its proper name, which is also its name on the map. zugspitze.de
// counts its valley section as a lift of its own; the feed doesn't.
//
// The feed also has runs 12 "Gletscherabfahrten" and 13 "Zufahrt Weißes Tal". They are neither on zugspitze.de's list nor
// on the official piste map, so they are left out. It lacks run 30, "Abfahrt Riffelriß", which is on the list.

const NOT_OFFICIAL = /^1[23] /;
const RIFFELRISS = /^(Abfahrt Riffelriß) \((30)\)$/;

/** The page's lift names as the feed has them. */
const feedName = (name: string) =>
  name.replace(/ \(.*\)$/, '').replace('Cable car Zugspitze', 'Seilbahn Zugspitze').replace('Brunntallift', 'Brunntal');

const feed = intermapsAdapter({
  cleanTitle: (t) => t.trim().replace(/^[A-D] (?=\S)/, '').replace(/^6er Sesselbahn /, '').replace(/^Zahnradbahn$/, 'Bayerische Zugspitzbahn'),
  skip: (title, kind) => kind === 'run' && NOT_OFFICIAL.test(title),
  liftHours: (html) => facilityHours(html, 'zugspitze-lifts', feedName),
});

function riffelriss(html: string | undefined): SourceItem[] {
  return facilities(html ?? '', 'zugspitze-slopes').flatMap(({ name, status }): SourceItem[] => {
    const m = RIFFELRISS.exec(name);
    return m ? [{ kind: 'run', source_name: `${m[2]} ${m[1]}`, source_id: m[2], status, raw_status: status, source_key: 'hours' }] : [];
  });
}

const adapter: StatusAdapter = {
  ...feed,
  parse: (raw, config) => [...feed.parse(raw, config), ...riffelriss(raw.hours)],
  undatedPart: 'run 30',
};

export default adapter;
