import { infosnowAdapter } from '../_shared/infosnow.ts';

// Infosnow's Adelboden-Lenk map, which also has adelbodenlenk, tschentenalp, engstligenalp and others. Betelberg has lifts A and pistes
// 1 to 17. The map's other pistes 1 to 5 are Oeschinensee's, shown without a state. "LSE" is the ski school's area at Stoss here and one
// at Bühlberg. The Cross Park (15) is in because our map has it as a piste; it would otherwise show 11's state, whose first stretch it shares.
export default infosnowAdapter({
  infosnow: {
    runSymbols: ['75'],
    skip: ({ number = '', symbol, state }) => (symbol === '75' ? number !== '15' : /^1[3-8]$/.test(symbol) ? parseInt(number) >= 18 || !state : !/^(A\d|LSE$)/.test(number)),
  },
});
