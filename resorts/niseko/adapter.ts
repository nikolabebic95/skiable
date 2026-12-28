import type { ResortConfig, StatusAdapter } from '../../scripts/lib/types.ts';
import { yukiyamaAdapter } from '../_shared/yukiyama.ts';

const areas = yukiyamaAdapter('niseko', { 393: 'Annupuri', 394: 'Niseko Village', 390: 'Grand Hirafu', 379: 'Hanazono' });

/** resort.yaml leaves out Annupuri's courses on purpose, so the shared adapter shouldn't miss them. */
const withoutAnnupuriCourses = (config: ResortConfig): ResortConfig => ({
  ...config,
  status_sources: [...config.status_sources, { key: 'courses_393', name: 'Annupuri courses', url: '', optional: true }],
});

const adapter: StatusAdapter = {
  ...areas,
  parse(raw, config, failed) {
    return areas
      .parse(raw, withoutAnnupuriCourses(config), failed)
      .filter((i) => !i.source_name.includes('非表示')) // "not shown": old entries Grand Hirafu keeps in the feed
      .map((i) => ({ ...i, source_name: i.source_name.replace(/^\d+\.\s*/, '') })); // the number on Grand Hirafu's map
  },
};

export default adapter;
