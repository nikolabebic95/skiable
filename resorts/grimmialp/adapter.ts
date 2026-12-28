import { infosnowAdapter, type InfosnowItem } from '../_shared/infosnow.ts';

/** Infosnow's Diemtigtal map has Wiriehorn, Springenboden and Grimmialp. Grimmialp has lifts G, H and I and pistes 11 to 17. Wiriehorn has
 *  an 11 too, at Tubelfärrich. */
export function isGrimmialp({ name, number = '', symbol }: InfosnowItem): boolean {
  return /^1[3-8]$/.test(symbol) ? /^1[1-7]$/.test(number) && !name.startsWith('Tubelfärrich') : /^[GHI]$/.test(number);
}

export default infosnowAdapter({ infosnow: { skip: (item) => !isGrimmialp(item) } });
