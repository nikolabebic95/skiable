import { dssAdapter } from '../_shared/opendatahub-dss.ts';

// Without Gitschberg Jochtal (sector 70): see ../gitschberg. Feldthurns has two ids.
const SECTORS = {
  '69': 'Plose',
  '72': 'Feldthurns',
  '73': 'Lüsen',
  '74': 'Villnöß',
  '1725551496': 'Terenten',
  '1725629570': 'Feldthurns',
};

export default dssAdapter({ where: (region, sector) => region === '10' && sector !== '70', sectors: SECTORS });
