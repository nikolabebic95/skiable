import { describe, expect, it } from 'vitest';
import { withRecentYear } from './yearless.ts';

const on = (day: string) => Date.parse(`${day}T18:00:00Z`);

describe('withRecentYear', () => {
  it('takes the latest year that is not in the future', () => {
    expect(withRecentYear('Dec 28, 6:43am', on('2026-12-28'))).toBe('2026-12-28T06:43:00');
    expect(withRecentYear('Dec 31, 12:05 PM', on('2027-01-02'))).toBe('2026-12-31T12:05:00');
    expect(withRecentYear('January 1, 12:10 AM', Date.parse('2026-12-31T23:30:00Z'))).toBe('2027-01-01T00:10:00');
  });

  it('gives nothing for text without a time', () => {
    expect(withRecentYear('Dec 28', on('2026-12-28'))).toBeUndefined();
    expect(withRecentYear('')).toBeUndefined();
  });
});
