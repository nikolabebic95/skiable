import { intermapsAdapter } from '../_shared/intermaps.ts';
import { isBivio } from '../_shared/intermapsAreas.ts';

// Source: the Intermaps feed for Savognin and Bivio. resorts/savognin shows the rest of it.
export default intermapsAdapter({ skip: (_title, _kind, _status, it) => !isBivio(it) });
