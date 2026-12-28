import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('manzherok');
const raw = loadFixtures('manzherok');
const items = adapter.parse(raw, config);
const find = (kind: string, name: string, from = items) => from.find((i) => i.kind === kind && i.source_name === name);

describe('manzherok adapter', () => {
  it('reads the latest list, and nothing that comes after skiing in it', () => {
    expect(items.filter((i) => i.kind === 'lift').map((i) => i.source_name)).toEqual([
      'Чуйский тракт', 'Восход', 'Ледник', 'София', 'Карусель', 'Легенда 390', 'Легенда 610', 'Легенда 1000', 'Траволатор',
    ]);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(42);
    expect(find('run', 'Тундра')).toMatchObject({ status: 'open', basis: "on the resort's list for 28 December" }); // not on the list for the 27th
    expect(adapter.updatedAt!(raw, config)).toEqual(new Date('2026-12-28T02:01:02Z'));
  });

  it("gives skiers' hours, not walkers', with evening skiing as a note", () => {
    expect(find('lift', 'Чуйский тракт')!.hours).toEqual({ opens: '09:00', closes: '16:00', note: 'and 18:15–22:00' });
    expect(find('run', 'Бия')!.hours).toEqual({ opens: '09:00', closes: '16:00', note: 'and 18:15–22:00' });
    expect(find('run', 'Лена')!.hours).toEqual({ opens: '09:00', closes: '16:00' });
    expect(find('lift', 'Легенда 610')!.hours).toEqual({ opens: '09:30', closes: '15:40' });
  });

  it('reads a later opening time after the name of a run', () => {
    const before = adapter.parse({ telegram: raw.telegram.replace('28 декабря вас ждут', '28 декабря') }, config);
    expect(find('run', 'Холодная', before)).toMatchObject({ basis: "on the resort's list for 27 December", hours: { opens: '12:00', closes: '16:15' } });
  });

  it('refuses a page without a list', () => {
    expect(() => adapter.parse({ telegram: raw.telegram.replaceAll('вас ждут', '') }, config)).toThrow('manzherok: no daily list');
  });
});
