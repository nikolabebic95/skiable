import { intermapsAdapter } from '../_shared/intermaps.ts';
import { isKappl } from '../_shared/intermapsAreas.ts';

// Source: the Intermaps feed for Kappl and See. resorts/kappl shows the rest of it.
export default intermapsAdapter({
  skip: (title, _kind, _status, it) => isKappl(it) || title === 'Rodelbahn',
});
