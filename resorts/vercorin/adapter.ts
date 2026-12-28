import { infosnowAdapter } from '../_shared/infosnow.ts';
import { onVercorin } from '../grimentzzinal/adapter.ts';

// The map also shows Grimentz-Zinal, across the valley.
export default infosnowAdapter({ infosnow: { skip: (item) => !onVercorin(item) } });
