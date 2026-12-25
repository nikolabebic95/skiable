import { dssAdapter } from '../_shared/opendatahub-dss.ts';

// One ski area over two of Dolomiti Superski's regions.
const SECTORS = {
  '43': 'Bellamonte',
  '67': 'Alpe Lusia',
};

export default dssAdapter({ where: (_, sector) => sector === '43' || sector === '67', sectors: SECTORS });
