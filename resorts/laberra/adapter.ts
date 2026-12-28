import { infosnowAdapter } from '../_shared/infosnow.ts';
import type { StatusAdapter } from '../../scripts/lib/types.ts';

const { parse } = infosnowAdapter();

// This map has no Last-Modified header, and says when it changed only at the end of the page, after the drawing.
export default { parse } satisfies StatusAdapter;
