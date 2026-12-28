import { takasuAdapter } from '../_shared/takasu.ts';

// Takasu Snow Park's page for the next day comes out at about 18:00; Dynaland has night skiing and updates in the early morning.
export default takasuAdapter({
  takasu: { name: 'Takasu Snow Park', plansNextDay: true },
  dynaland: { name: 'Dynaland' },
});
