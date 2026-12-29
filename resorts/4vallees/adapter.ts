import { infosnowAdapter } from '../_shared/infosnow.ts';

export default infosnowAdapter({
  infosnow: {
    // Snow parks, the ski cross and the fun slope, which our map draws as runs.
    runSymbols: ['19', '75', '162'],
    // An avalanche search practice area and a children's area, not runs; and the park at Thyon, which stays open on the
    // map at night, when all around it is closed.
    skip: (i) => ['DVA Park', 'Gaspard', 'Centralpark'].includes(i.name),
  },
});
