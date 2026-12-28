import { intermapsAdapter } from '../_shared/intermaps.ts';

// Confin numbers its runs and letters its lifts, Pian Cales the other way round: "10. Gare", "B. Tre Omen".
const code = (title: string) => /^(\d+|[A-Z]) /.exec(title)?.[1];

export default intermapsAdapter({
  cleanTitle: (title) => title.replace(/^(\d+|[A-Z])\. /, '$1 '),
  runNumber: code,
  liftNumber: code,
});
