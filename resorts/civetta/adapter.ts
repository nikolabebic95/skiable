import { dssAdapter } from '../_shared/opendatahub-dss.ts';

const SECTORS = {
  '51': 'Alleghe',
  '52': 'Zoldo',
  '53': 'Palafavera',
  '54': 'Selva di Cadore',
};

export default dssAdapter({ where: (region) => region === '12', sectors: SECTORS });
