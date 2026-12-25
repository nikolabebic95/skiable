import { describe, expect, it } from 'vitest';
import type { ResortIndexEntry } from '../../scripts/lib/types.ts';
import { parseLink, viewLink } from './permalink.ts';

const hintertux: ResortIndexEntry = { id: 'hintertux', name: 'Hintertuxer Gletscher', country: 'AT', bbox: [11.6, 47, 11.7, 47.1], center: [11.66, 47.07], zoom: 13 };
const parse = (search: string) => parseLink(search, [hintertux]);

describe('parseLink', () => {
  it('reads a resort, or latitude, longitude and zoom', () => {
    expect(parse('?resort=hintertux')).toEqual({ resort: hintertux });
    expect(parse('?at=47.087,11.667,14')).toEqual({ center: [11.667, 47.087], zoom: 14 });
    // As chat apps may rewrite it.
    expect(parse('?at=47.087%2C%2011.667%2C%2014&utm_source=x')).toEqual({ center: [11.667, 47.087], zoom: 14 });
  });

  it('prefers `at` over `resort`', () => {
    expect(parse('?resort=hintertux&at=-33.5,-70.25,9.5')).toEqual({ center: [-70.25, -33.5], zoom: 9.5 });
    expect(parse('?resort=hintertux&at=nowhere')).toBe('broken');
  });

  it('is not a link without either', () => {
    expect(parse('')).toBeUndefined();
    expect(parse('?utm_source=x')).toBeUndefined();
  });

  it.each(['?resort=atlantis', '?resort=', '?at=', '?at=47,11', '?at=47,,14', '?at=47,11,14,1', '?at=91,11,14', '?at=47,181,14', '?at=47,11,99', '?at=47,11,-1', '?at=1e1,11,14'])('calls %s broken', (search) => {
    expect(parse(search)).toBe('broken');
  });
});

describe('viewLink', () => {
  it('makes a short link that opens the same view', () => {
    const link = viewLink('https://example.org/skiable/', 47.08712345, 11.66700001, 14.256);
    expect(link).toBe('https://example.org/skiable/?at=47.08712,11.667,14.26');
    expect(parse(new URL(link).search)).toEqual({ center: [11.667, 47.08712], zoom: 14.26 });
  });

  it('never makes a broken link from a tiny number or a negative zoom', () => {
    expect(viewLink('/', 0.0000001, -0.0000001, -0.4)).toBe('/?at=0,0,0');
  });
});
