import type { StatusAdapter } from '../../scripts/lib/types.ts';

// Cortina has no fetchable status source (see resort.yaml); all of its runs and lifts come from schedule.yaml.
const adapter: StatusAdapter = {
  parse: () => [],
};

export default adapter;
