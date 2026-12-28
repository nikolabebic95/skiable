import { infosnowAdapter } from '../_shared/infosnow.ts';

// Infosnow's Adelboden-Lenk map, which also has adelbodenlenk, betelberg, engstligenalp and others. Tschentenalp has lifts D and pistes
// 72 to 75.
export default infosnowAdapter({
  infosnow: { skip: ({ number = '', symbol }) => !(/^1[3-8]$/.test(symbol) ? /^7\d/ : /^D\d/).test(number) },
});
