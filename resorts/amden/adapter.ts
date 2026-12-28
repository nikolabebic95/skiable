import { intermapsAdapter } from '../_shared/intermaps.ts';

export default intermapsAdapter({
  cleanTitle: (title) => title.replace(/^(?:Piste|Pistenverbindung|Skilift|Sesselbahn) /, ''),
});
