import { infosnowAdapter, type InfosnowItem } from '../_shared/infosnow.ts';

// Vercorin, across the valley, is on the same map and pass but not connected. It has lettered lifts, and its own pistes 1 to 13.
const VERCORIN_PISTES = '12113 12114 12115 12116 12117 12118 12120 12121 12122 12123 13431 13432 1981197'.split(' ');

export const onVercorin = ({ id, number }: InfosnowItem) => /^[A-K]$/.test(number ?? '') || VERCORIN_PISTES.includes(id.split('_')[0]);

export default infosnowAdapter({ infosnow: { skip: onVercorin } });
