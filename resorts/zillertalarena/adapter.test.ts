import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('zillertalarena'), loadResortConfig('zillertalarena'));
const run = (name: string) => items.find((i) => i.kind === 'run' && i.source_name === name);

describe('zillertalarena adapter', () => {
  it('reads the piste number wherever the title has it', () => {
    expect(run('31 Isskogel Talabfahrt Gerlos')).toMatchObject({ source_id: '31', status: 'open' });
    expect(run('Gerlosplatte Nr. 70 X-Press I')).toMatchObject({ source_id: '70', status: 'open' });
    expect(run('Skipiste 20a')).toMatchObject({ source_id: '20a', status: 'closed' });
    expect(run('Funty-Piste')?.source_id).toBeUndefined();
  });

  it('keeps two runs with the same number and title apart', () => {
    const ids = items.filter((i) => i.source_name === '18 Zell am Ziller').map((i) => i.source_id);
    expect(ids).toEqual(['18 R_45162', '18 R_45218']);
  });

  it('counts a lift in preparation as closed', () => {
    expect(items.find((i) => i.source_name === '2er Sonnalm')).toMatchObject({ raw_status: 'in_preparation', status: 'closed' });
  });
});
