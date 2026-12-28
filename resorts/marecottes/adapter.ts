import { infosnowReportAdapter } from '../_shared/infosnow-report.ts';

// This station's update time moves every 15 minutes without anything changing, so it would hide that the report is frozen.
const { sourceChangedAt: _, ...adapter } = infosnowReportAdapter();

export default adapter;
