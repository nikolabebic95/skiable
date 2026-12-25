import { dssAdapter } from '../_shared/opendatahub-dss.ts';

// Without Alpe Lusia (sector 67): see ../lusia. The two buses between them have no sector.
const SECTORS = {
  '62': 'San Pellegrino / Falcade',
};

export default dssAdapter({ where: (region, sector) => region === '11' && sector !== '67', sectors: SECTORS });
