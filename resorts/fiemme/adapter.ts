import { dssAdapter } from '../_shared/opendatahub-dss.ts';

// Without Bellamonte (sector 43), which skis with Alpe Lusia: see ../lusia.
const SECTORS = {
  '39': 'Alpe Cermis',
  '40': 'Pampeago',
  '41': 'Obereggen',
  '42': 'Predazzo',
  '44': 'Passo Lavazè',
  '45': 'Deutschnofen / Petersberg',
  '28624570': 'Jochgrimm',
};

export default dssAdapter({ where: (region, sector) => region === '8' && sector !== '43', sectors: SECTORS });
