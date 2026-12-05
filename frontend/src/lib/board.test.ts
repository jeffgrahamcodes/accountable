import { describe, expect, it } from 'vitest';
import type { Columns, Deal, StageKey } from '../api/types';
import { boardTotals, cardPlace, columnTotals, moveCard, placeOf, putBack, type StageRules } from './board';

const rules: StageRules = {
  today: '2026-12-03',
  probability: { new: 10, qualified: 25, proposal: 50, negotiation: 75, won: 100, lost: 0 },
};

let nextId = 1;
function deal(stage: StageKey, name: string, value: number, extra: Partial<Deal> = {}): Deal {
  const probability = extra.probability ?? rules.probability[stage];
  return {
    id: nextId++,
    name,
    organization_id: 1,
    organization_name: 'Harbor Point Logistics',
    contact_id: null,
    contact_name: null,
    stage,
    value,
    probability,
    close_date: '2026-12-20',
    position: 0,
    expected_revenue: Math.floor((value * probability + 50) / 100),
    late: false,
    ...extra,
  };
}

function board(): Columns {
  nextId = 1;
  return {
    new: [deal('new', 'N1', 10_000), deal('new', 'N2', 20_000)],
    qualified: [],
    proposal: [deal('proposal', 'P1', 1_001), deal('proposal', 'P2', 40_000)],
    negotiation: [deal('negotiation', 'G1', 30_000, { probability: 80 })],
    won: [deal('won', 'W1', 50_000)],
    lost: [deal('lost', 'L1', 5_000)],
  };
}

const names = (columns: Columns, stage: StageKey) => columns[stage].map((d) => d.name);
const idOf = (columns: Columns, name: string) =>
  Object.values(columns)
    .flat()
    .find((d) => d.name === name)!.id;

describe('moving a card', () => {
  it('to another column before a card gives the right order in both columns', () => {
    const before = board();
    const after = moveCard(before, idOf(before, 'N1'), 'proposal', idOf(before, 'P2'), rules);
    expect(names(after, 'new')).toEqual(['N2']);
    expect(names(after, 'proposal')).toEqual(['P1', 'N1', 'P2']);
    expect(names(before, 'new')).toEqual(['N1', 'N2']); // the old board is untouched
  });

  it('to the bottom of another column', () => {
    const before = board();
    const after = moveCard(before, idOf(before, 'N2'), 'qualified', null, rules);
    expect(names(after, 'qualified')).toEqual(['N2']);
    const again = moveCard(after, idOf(after, 'N1'), 'qualified', null, rules);
    expect(names(again, 'qualified')).toEqual(['N2', 'N1']);
  });

  it('within a column changes only the order', () => {
    const before = board();
    const after = moveCard(before, idOf(before, 'P2'), 'proposal', idOf(before, 'P1'), rules);
    expect(names(after, 'proposal')).toEqual(['P2', 'P1']);
    expect(after.proposal.find((d) => d.name === 'P2')).toEqual(before.proposal.find((d) => d.name === 'P2'));
    expect(boardTotals(after)).toEqual(boardTotals(before));
  });

  it('takes the new stage, its probability and, for Won, today as the close date', () => {
    const before = board();
    const after = moveCard(before, idOf(before, 'G1'), 'won', null, rules);
    const moved = after.won.find((d) => d.name === 'G1')!;
    expect(moved).toMatchObject({ stage: 'won', probability: 100, close_date: '2026-12-03', late: false });
    const back = moveCard(after, moved.id, 'negotiation', null, rules);
    expect(back.negotiation[0]).toMatchObject({ probability: 75, close_date: '2026-12-03', late: false });
  });

  it('marks a card late when it moves back to an open stage after its close date', () => {
    const before = board();
    before.won[0] = { ...before.won[0], close_date: '2026-11-20' };
    const after = moveCard(before, before.won[0].id, 'proposal', null, rules);
    expect(after.proposal.at(-1)).toMatchObject({ late: true, close_date: '2026-11-20', probability: 50 });
  });

  it('to the bottom of a column when the card it was dropped above is not in it', () => {
    const before = board();
    const after = moveCard(before, idOf(before, 'N1'), 'proposal', idOf(before, 'W1'), rules);
    expect(names(after, 'proposal')).toEqual(['P1', 'P2', 'N1']);
    expect(names(after, 'won')).toEqual(['W1']);
  });

  it('leaves the board as it is when the card is not on it', () => {
    const before = board();
    expect(moveCard(before, 999, 'won', null, rules)).toBe(before);
    expect(cardPlace(before, 999)).toBeNull();
    expect(placeOf(before, 999)).toBeNull();
  });

  it('reports where a card sits', () => {
    const columns = board();
    expect(placeOf(columns, idOf(columns, 'P1'))).toEqual({ stage: 'proposal', beforeId: idOf(columns, 'P2') });
    expect(placeOf(columns, idOf(columns, 'P2'))).toEqual({ stage: 'proposal', beforeId: null });
  });
});

describe('totals', () => {
  it('give each column its count, value and expected revenue', () => {
    const columns = board();
    expect(columnTotals('new', columns.new)).toEqual({ count: 2, value: 30_000, expected: 3_000 });
    expect(columnTotals('proposal', columns.proposal)).toEqual({ count: 2, value: 41_001, expected: 501 + 20_000 });
  });

  it('give Won and Lost their count and value only', () => {
    const columns = board();
    expect(columnTotals('won', columns.won)).toEqual({ count: 1, value: 50_000, expected: 0 });
    expect(columnTotals('lost', columns.lost)).toEqual({ count: 1, value: 5_000, expected: 0 });
  });

  it('change correctly for the board when a card moves', () => {
    const before = board();
    expect(boardTotals(before)).toEqual({ count: 5, value: 101_001, expected: 3_000 + 20_501 + 24_000 });
    const won = moveCard(before, idOf(before, 'P2'), 'won', null, rules);
    expect(boardTotals(won)).toEqual({ count: 4, value: 61_001, expected: 3_000 + 501 + 24_000 });
    const promoted = moveCard(before, idOf(before, 'N2'), 'negotiation', null, rules);
    expect(boardTotals(promoted)).toEqual({ count: 5, value: 101_001, expected: 1_000 + 20_501 + 24_000 + 15_000 });
  });
});

describe('undoing one move', () => {
  it('puts the card back as it was, in its old place', () => {
    const before = board();
    const from = cardPlace(before, idOf(before, 'P1'))!;
    const moved = moveCard(before, idOf(before, 'P1'), 'won', null, rules);
    const undone = putBack(moved, from);
    expect(names(undone, 'proposal')).toEqual(['P1', 'P2']);
    expect(names(undone, 'won')).toEqual(['W1']);
    expect(undone.proposal[0]).toEqual(before.proposal[0]);
  });

  it('keeps the moves made after it', () => {
    const before = board();
    const fromN1 = cardPlace(before, idOf(before, 'N1'))!;
    const first = moveCard(before, idOf(before, 'N1'), 'qualified', null, rules);
    const second = moveCard(first, idOf(first, 'P2'), 'negotiation', idOf(first, 'G1'), rules);
    // The first move fails while the second is still waiting.
    const undone = putBack(second, fromN1);
    expect(names(undone, 'new')).toEqual(['N1', 'N2']);
    expect(names(undone, 'qualified')).toEqual([]);
    expect(names(undone, 'negotiation')).toEqual(['P2', 'G1']);
    expect(names(undone, 'proposal')).toEqual(['P1']);
  });

  it('goes back to its old position when the card below it has moved away', () => {
    const before = board();
    const fromN1 = cardPlace(before, idOf(before, 'N1'))!;
    const first = moveCard(before, idOf(before, 'N1'), 'won', null, rules);
    const second = moveCard(first, idOf(first, 'N2'), 'qualified', null, rules);
    const undone = putBack(second, fromN1);
    expect(names(undone, 'new')).toEqual(['N1']);
    expect(names(undone, 'qualified')).toEqual(['N2']);
    expect(names(undone, 'won')).toEqual(['W1']);
  });
});
