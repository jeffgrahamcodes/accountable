import { describe, expect, it } from 'vitest';
import type { Dashboard, FollowUp } from './types';
import { followUpPlace, withFollowUpBack, withoutFollowUp } from './hooks';

const item = (id: number, follow_up_date: string): FollowUp => ({
  id,
  type: 'call',
  description: `Follow-up ${id}`,
  follow_up_date,
  record: { kind: 'contact', id: 1, name: 'Dana Ruiz' },
});

const dashboard = (): Dashboard =>
  ({
    summary: { overdue: 2, due: 2 },
    follow_ups: {
      overdue: [item(1, '2026-11-28'), item(2, '2026-12-01')],
      today: [item(3, '2026-12-03')],
      next: [item(4, '2026-12-07')],
    },
  }) as Dashboard;

const ids = (d: Dashboard) => [d.follow_ups.overdue, d.follow_ups.today, d.follow_ups.next].map((g) => g.map((f) => f.id));

describe('undoing one follow-up marked done', () => {
  it('puts it back in its place, with the summary counts', () => {
    const before = dashboard();
    const place = followUpPlace(before, 1)!;
    const undone = withFollowUpBack(withoutFollowUp(before, 1), place);
    expect(ids(undone)).toEqual([[1, 2], [3], [4]]);
    expect(undone.summary).toEqual({ overdue: 2, due: 2 });
  });

  it('keeps the others marked done after it off the list', () => {
    const before = dashboard();
    const place = followUpPlace(before, 1)!;
    const both = withoutFollowUp(withoutFollowUp(before, 1), 2);
    // The first fails while the second is still waiting.
    const undone = withFollowUpBack(both, place);
    expect(ids(undone)).toEqual([[1], [3], [4]]);
    expect(undone.summary).toEqual({ overdue: 1, due: 2 });
  });
});
