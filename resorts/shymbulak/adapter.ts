import type { StatusAdapter } from '../../scripts/lib/types.ts';

// No live status source; see resort.yaml.
export default { parse: () => [] } satisfies StatusAdapter;
