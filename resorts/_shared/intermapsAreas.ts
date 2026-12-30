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

/** In the `kappl_see` feed: Kappl's items. Anything new shows up as unmatched in See. */
const KAPPL = new Set(
  [
    'L_98543 L_98544 L_98545 L_98546 L_98547 L_98548 L_98549 L_98550 L_98572 L_98573',
    'R_98551 R_98552 R_98553 R_98554 R_98555 R_98556 R_98557 R_98558 R_98559 R_98560 R_98561 R_98562 R_98563 R_98564',
    'R_98565 R_98566 R_98567 R_98568 R_98569 R_98574 R_98575 R_98576 R_98580',
  ].flatMap((ids) => ids.split(' ')),
);

export const isKappl = (item: IntermapsItem): boolean => KAPPL.has(item.id ?? '');
