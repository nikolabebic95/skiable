import { dssAdapter } from '../_shared/opendatahub-dss.ts';

const SECTORS = {
  '46': 'Passo Rolle',
  '47': 'Tognola / Ces',
  '48': 'Col Verde',
  '49': 'Prà delle Nasse',
};

export default dssAdapter({ where: (region) => region === '9', sectors: SECTORS });
