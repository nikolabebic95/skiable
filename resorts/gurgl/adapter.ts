import { fieldNumber, intermapsAdapter } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) behind the map on gurgl.com
// (https://winter.intermaps.com/obergurgl_hochgurgl).
//
// Ids: run numbers come from the number field ("6a" for "Piste 6a Festkogl"). 6, 12 and 35 are each two runs, which get
// the feed id added ("6 R_84684"). Lifts have none; their titles start with type and seats ("10EUB Rosskarbahn I").

export default intermapsAdapter({
  runNumber: (_title, it) => fieldNumber(it) || undefined,
  cleanTitle: (title) => title.replace(/^(\d+(EUB|SB)|SL) /, ''),
  splitRepeats: true,
});
