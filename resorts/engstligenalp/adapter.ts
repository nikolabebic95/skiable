import { infosnowAdapter } from '../_shared/infosnow.ts';

// Infosnow's Adelboden-Lenk map, which also has adelbodenlenk, betelberg, tschentenalp and others. Engstligenalp has lifts E and pistes
// 100 to 108, 111 and 112. Elsigenalp has a 111 and a 112 too, with other names.
export default infosnowAdapter({
  infosnow: {
    skip: ({ name, number = '', symbol }) =>
      /^1[3-8]$/.test(symbol) ? !(/^10[0-8]$/.test(number) || ['111 Kinderpiste', '112 Ponypiste'].includes(`${number} ${name}`)) : !/^E\d/.test(number),
  },
});
