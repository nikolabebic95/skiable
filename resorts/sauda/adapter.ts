import { fnuggAdapter } from '../_shared/fnugg.ts';

// Fnugg's weekly hours have every weekday as closed, but the resort's own hours list many weekdays as open.
export default fnuggAdapter(89, {
  doubtClosed: true,
  alike: [
    ['lift:Parallellen, T-krok', 'lift:Alpinisten, T-krok'],
    ['run:Tjuanut rød 1'], // listed twice
    ['run:Tjuanut blå 1', 'run:Tjuanut blå 2'],
  ],
});
