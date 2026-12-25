import { infosnowAdapter } from '../_shared/infosnow.ts';

// The map covers the whole Adelboden-Lenk-Kandersteg pass. This resort is the linked area between Adelboden and Lenk:
// lifts B (Metsch), C (Silleren and Chuenisbärgli) and G (practice lifts), pistes 18 to 69 and 80 to 86. Not connected to it are
// Betelberg (lifts A, LSE; pistes 1 to 17), Tschentenalp (D; 72 to 75), Engstligenalp (E; 100 to 112), Elsigen-Metsch
// (F; 110 to 127), Kandersteg and Oeschinensee (1, J, K, L; 1 to 5) and Gemmi (O, P).
export default infosnowAdapter({
  infosnow: {
    skip: ({ number = '', symbol }) => {
      const n = parseInt(number);
      const run = ['13', '14', '15', '16', '17', '18'].includes(symbol);
      return run ? n < 18 || (n >= 70 && n < 80) || n >= 100 : !/^[BCG]\d/.test(number);
    },
  },
});
