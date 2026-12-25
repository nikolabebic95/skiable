import { intermapsAdapter, titleNumber } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) behind Kronplatz's interactive ski map
// (https://winter.intermaps.com/kronplatz). It covers Kronplatz and the small areas on the same ski pass (Terenten,
// Riepen, Antermoia, Gsieser Tal).
//
// Ids: lifts and slopes both start their title with the official number ("106 Korer", "2B Trasse", "32R Nordica Arena").
// A few slopes come in several segments with the same title (e.g. "40B Sorega" twice).

export default intermapsAdapter({ liftNumber: titleNumber, mergeSegments: true });
