import { dssAdapter } from '../_shared/opendatahub-dss.ts';

// Region 10 also has the Plose: see ../plose.
const SECTORS = {
  '70': 'Gitschberg Jochtal',
};

export default dssAdapter({ where: (_, sector) => sector === '70', sectors: SECTORS });
