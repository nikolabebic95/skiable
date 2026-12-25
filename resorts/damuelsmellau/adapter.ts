import { intermapsAdapter, NON_SKI } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) behind the panorama on damuels-mellau.at
// (https://winter.intermaps.com/damuels_mellau_faschina).
// "Nachtskilauf am Guggernülli-Lift" is dropped: evening opening of a slope that is listed itself.
//
// Ids: runs start with their number. Damüls, Faschina and the ski routes each count from 1, so a repeated number gets the
// feed id added ("1 R_69197"). Lifts have none.
// Lift titles start with the kind ("6er Sesselbahn Ragaz"), which OpenStreetMap leaves out.

export default intermapsAdapter({
  nonSki: new RegExp(`${NON_SKI.source}|night skiing`, 'i'),
  splitRepeats: true,
  cleanTitle: (title) => title.replace(/^(?:\d+er |doppel)?(?:sesselbahn|gondelbahn|schlepplift) /i, ''),
});
