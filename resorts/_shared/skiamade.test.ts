import { describe, expect, it } from 'vitest';
import { isRun, parseSkiAmade } from './skiamade.ts';

const slope = (state: string, name: string, type: string, uptime = '-') => `<tbody><tr>
  <td><span aria-describedby="legend-state-${state}"></span></td>
  <td headers="slope-facility-name">${name}</td>
  <td headers="slope-facility-type"><span aria-describedby="legend-${type}"></span></td>
  <td headers="slope-facility-uptime">${uptime}</td></tr></tbody>`;
const page = (...rows: string[]) => JSON.stringify({ success: true, html: `<table>${rows.join('')}</table>` });

describe('parseSkiAmade', () => {
  it('takes only a stated opened or closed as open or closed, and hours only when open', () => {
    const list = parseSkiAmade(page(slope('opened', 'A', 'easy', '08:45 - 15:45'), slope('closed', 'B', 'hard', '08:45 - 15:45'), slope('preparation', 'C', 'medium')), 'x');
    expect(list.map((f) => f.status)).toEqual(['open', 'closed', 'unknown']);
    expect(list.map((f) => f.hours)).toEqual([{ opens: '08:45', closes: '15:45' }, undefined, undefined]);
  });

  it('tells runs and ski routes from the rest', () => {
    const list = parseSkiAmade(page(slope('opened', 'A', 'route-easy'), slope('opened', 'B', 'snowpark'), slope('opened', 'C', 'rodelbahn')), 'x');
    expect(list.filter(isRun).map((f) => f.name)).toEqual(['A']);
  });

  it('calls a row without a name by its number or its elevations', () => {
    const unnamed = (type: string, cells: string) => slope('opened', '', type).replace('</tr>', `${cells}</tr>`);
    const list = parseSkiAmade(page(
      unnamed('easy', '<td headers="slope-facility-number"> 37a </td>'),
      unnamed('lift', '<td headers="slope-facility-vally">1535</td><td headers="slope-facility-mountain">1865</td>'),
      slope('closed', '', 'pistentouren'),
    ), 'x');
    expect(list.map((f) => f.name)).toEqual(['37a', '1535-1865']);
  });

  it('throws when nothing is listed', () => {
    expect(() => parseSkiAmade(page(), 'planai-runs')).toThrow(/planai-runs/);
  });
});
