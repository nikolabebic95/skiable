import { infosnowAdapter } from '../_shared/infosnow.ts';

// Two pistes on the map are P1, and most have no number. The map also has a chairlift of Schwarzsee's, in another canton.
export default infosnowAdapter({ infosnow: { key: 'id', skip: ({ name }) => name === 'Sesselbahn Kaiseregg' } });
