import type { IntermapsItem } from './intermaps.ts';

// Which items of an Intermaps feed belong to which of the two resorts that read it. One of them keeps what the other
// drops, so nothing falls between them.

/** In the `gstaad` feed, which names no areas: the items of Glacier 3000, by title. */
export const isGlacier3000 = (title: string): boolean =>
  /scex rouge|olden|cabane|d[ôo]me|tsanfleuron|quille|yeti|black wall|red run|martisberg|reusch|pierres-pointes|croisée/i.test(title);

/** In the `savognin_bivio_albula` feed: Bivio's items. Anything new shows up as unmatched in Savognin. */
const BIVIO = new Set(
  [
    'L_24412 L_24413 L_24414 L_24415',
    'R_24416 R_24417 R_24418 R_24419 R_24420 R_24421 R_24446 R_24447 R_24449 R_24450 R_24456 R_24458 R_24459 R_24460 R_42777 R_64285',
  ].flatMap((ids) => ids.split(' ')),
);

export const isBivio = (item: IntermapsItem): boolean => BIVIO.has(item.id ?? '');
