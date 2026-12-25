import { vailResortsAdapter } from '../_shared/vail-resorts.ts';

export default vailResortsAdapter({
  // Two different runs are called Expressway, one on each mountain.
  areaLabel: (area) => area.split(' / ')[0],
  liftSector: (mountain) => mountain.replace(/ Lifts$/, ''),
  // The valley sections run on until 17:30 for the ride down.
  noRunHours: /- Lower$/,
});
