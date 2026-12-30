import { describe, expect, it } from 'vitest';
import type { ItemStatus, SourceItem } from '../../scripts/lib/types.ts';
import { settleSharedLine } from './shared-line.ts';

const settle = (...states: ItemStatus[]) => {
  const parts: SourceItem[] = states.map((status) => ({ kind: 'run', source_name: 'Upper', status, raw_status: status }));
  settleSharedLine(parts);
  return parts.map((p) => p.status);
};

describe('settleSharedLine', () => {
  it('keeps every state while a part is open', () => {
    expect(settle('open', 'closed', 'unknown')).toEqual(['open', 'closed', 'unknown']);
  });

  it('is unknown when no part is open and they disagree', () => {
    expect(settle('closed', 'unknown')).toEqual(['unknown', 'unknown']);
    expect(settle('closed', 'closed')).toEqual(['closed', 'closed']);
  });
});
