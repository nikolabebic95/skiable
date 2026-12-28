import { infosnowReportAdapter } from '../_shared/infosnow-report.ts';

// The list of pistes has the Ponylift's with a lift's symbol (1) and the two connections with a symbol of their own (167).
export default infosnowReportAdapter({ runSymbols: [1, 167] });
