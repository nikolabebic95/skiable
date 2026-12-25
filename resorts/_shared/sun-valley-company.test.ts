import { describe, expect, it } from 'vitest';
import type { ResortConfig } from '../../scripts/lib/types.ts';
import { sunValleyCompanyAdapter } from './sun-valley-company.ts';

const config = { id: 'test', timezone: 'America/Denver' } as ResortConfig;
const adapter = sunValleyCompanyAdapter({ mountain: 'base', skipAreas: ['Access Gates'] });

const status = (icon: string) => `<td><i class="mc__icon mc__icon-${icon}"></i><span class="sr-only">${icon}</span></td>`;
const lift = (name: string, type: string, icon: string, hours: string) => `<tr><td>${name}</td><td>${type}</td>${status(icon)}<td>${hours}</td></tr>`;
const trail = (name: string, icon: string) => `<tr><td><i class="mc__icon mc__icon-easy"></i>${name}</td>${status(icon)}<td><i class="mc__icon mc__icon-groomed"></i></td><td></td></tr>`;
const area = (name: string, rows: string) =>
  `<div class="js-accordion"><button class="accordion__toggle">${name} <span>Toggle accordion</span></button><table><thead><tr><th>Name</th></tr></thead><tbody>${rows}</tbody></table></div>`;
const page = (lifts: string, trails: string, rest = '') => ({
  official: `${rest}<div class="js-mc__tab" data-tab="lifts-base">${lifts}</div><div class="js-mc__tab" data-tab="trails-base">${trails}</div>`,
});
const LIFTS = area('Base', lift('Tram', 'Tram', 'open', '9:00 AM &#x2013; 4:00 PM'));
const TRAILS = area('Needles', trail('Dan', 'open'));

describe('Sun Valley Company adapter', () => {
  it("reads every state in the page's key, and doesn't guess at others", () => {
    const states = ['open', 'closed', 'hold', 'delayed', 'scheduled', 'expected', 'new-state'];
    const items = adapter.parse(page(LIFTS, area('Needles', states.map((s) => trail(s, s)).join(''))), config);
    expect(items.filter((i) => i.kind === 'run').map((i) => i.status)).toEqual(['open', 'closed', 'closed', 'closed', 'unknown', 'unknown', 'unknown']);
  });

  it('leaves out the skipped areas', () => {
    const items = adapter.parse(page(LIFTS, area('Access Gates', trail('The Wallow', 'open')) + area('Needles', trail('The Wallow', 'closed'))), config);
    expect(items.filter((i) => i.kind === 'run')).toMatchObject([{ source_name: 'The Wallow', status: 'closed', sector: 'Needles' }]);
  });

  it('takes the resort hours from the lifts that are running, without carpets and tows', () => {
    const lifts = [
      lift('Tram', 'Tram', 'open', '9:30 AM &#x2013; 3:30 PM'),
      lift('Chair', 'Chair', 'hold', '8:00 AM &#x2013; 5:00 PM'),
      lift('Quad', 'Chair', 'open', '10:00 AM &#x2013; 4:00 PM'),
      lift('Carpet', 'Conveyor Lift', 'open', '8:30 AM &#x2013; 4:30 PM'),
      lift('Night', 'Chair', 'open', ''),
    ].join('');
    const raw = page(area('Base', lifts), TRAILS);
    expect(adapter.hours(raw, config)).toEqual([{ opens: '09:30', closes: '16:00' }]);
    expect(adapter.parse(raw, config).find((i) => i.source_name === 'Night')?.hours).toBeUndefined();
  });

  it('puts the right year on a report from before New Year', () => {
    const rest = (stamp: string) => `<div class="mc-weather"><p class="mc__heading">January 2, 2027</p></div><p class="mc__timestamp">Last Updated: ${stamp} MT</p>`;
    expect(adapter.sourceChangedAt(page(LIFTS, TRAILS, rest('Dec 31, 12:05 AM')), config)).toBe('2026-12-31T00:05:00');
    expect(adapter.sourceChangedAt(page(LIFTS, TRAILS, rest('Jan 2, 5:32 PM')), config)).toBe('2027-01-02T17:32:00');
    expect(adapter.sourceChangedAt(page(LIFTS, TRAILS), config)).toBeUndefined();
  });

  it('refuses a page without lifts or trails', () => {
    expect(() => adapter.parse(page('', TRAILS), config)).toThrow('no lifts');
    expect(() => adapter.parse(page(LIFTS, ''), config)).toThrow('no runs');
  });
});
