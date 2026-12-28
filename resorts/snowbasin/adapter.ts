import { sunValleyCompanyAdapter } from '../_shared/sun-valley-company.ts';

// The access gates are points where the ski patrol lets people through, often named after the run behind them.
export default sunValleyCompanyAdapter({ mountain: 'base', skipAreas: ['Access Gates'] });
