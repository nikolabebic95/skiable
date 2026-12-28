import { infosnowAdapter } from '../_shared/infosnow.ts';

// Glacier 3000 is on the same map and pass but not connected. Its lifts have no letter; its pistes are 100 to 115 and
// Egg, a 17 like Villars' Chaux Ronde.
const GLACIER_LIFTS = [
  'Col du Pillon - Cabane',
  'Cabane - Scex Rouge',
  'Reusch - Oldenegg',
  'Oldenalp - Oldenegg',
  'Oldenegg - Cabane',
  'Glacier - Scex Rouge',
  'Dôme',
  'Tsanfleuron',
  'Quille du Diable',
];

export default infosnowAdapter({
  infosnow: {
    skip: ({ name, number }) => (number ? parseInt(number) >= 100 || name === 'Egg' : GLACIER_LIFTS.includes(name)),
  },
});
