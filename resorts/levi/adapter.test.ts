import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';

const raw = { levi_script: readFileSync(new URL('./fixtures/levi_script.html', import.meta.url), 'utf8') };
const items = adapter.parse(raw);
const run = (id: string) => items.find((i) => i.kind === 'run' && i.source_id === id);
const lift = (name: string) => items.find((i) => i.kind === 'lift' && i.source_name === name);

describe('levi adapter', () => {
  it('gives every slope and lift once', () => {
    const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
    expect([count('run', 'open'), count('run', 'closed'), count('run', 'unknown')]).toEqual([26, 21, 0]);
    expect([count('lift', 'open'), count('lift', 'closed'), count('lift', 'unknown')]).toEqual([16, 12, 0]);
    expect(items.filter((i) => i.source_name.startsWith('SE '))).toHaveLength(1);
    expect(items.some((i) => /reitti/.test(i.source_name))).toBe(false);
  });

  it("takes a slope's number from its name, not from its row", () => {
    expect(run('E.1')).toMatchObject({ status: 'open', hours: { opens: '09:30', closes: '19:00' } });
    expect(run('5.3')).toMatchObject({ source_name: '5.3', status: 'closed' });
    expect(run('7B.2')).toMatchObject({ status: 'closed' });
    expect(run('9.1')).toMatchObject({ source_name: '9.1 Junior Park', status: 'open' });
    expect(items.find((i) => i.source_name === 'Mini Park')?.source_id).toBeUndefined();
    expect(run('41')).toBeUndefined();
  });

  it('reads the lifts, with their letters and without the marks', () => {
    expect(lift('8 Etelä')).toMatchObject({ status: 'closed' });
    expect(lift('Taalon sompa')).toMatchObject({ status: 'closed' });
    expect(lift('W Levi West')).toMatchObject({ status: 'closed', basis: 'closed because of wind' });
  });

  it('fails loudly when the file has no slopes', () => {
    expect(() => adapter.parse({ levi_script: '<html>' })).toThrow();
  });
});
