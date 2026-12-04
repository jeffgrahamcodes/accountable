import { describe, expect, it } from 'vitest';
import { expected, groupExpected } from './expected';

// The same hand-worked cases as backend/tests/test_dashboard.py.
describe('expected revenue', () => {
  it('is value times probability in whole dollars, with halves rounded up', () => {
    expect(expected(48_500, 25)).toBe(12_125);
    expect(expected(1_001, 50)).toBe(501);
    expect(expected(1_003, 50)).toBe(502);
    expect(expected(1_005, 10)).toBe(101);
    expect(expected(999, 0)).toBe(0);
    expect(expected(999, 100)).toBe(999);
  });

  it('sums only the open deals for a group', () => {
    const deals = [
      { stage: 'new' as const, value: 1_005, probability: 10 },
      { stage: 'proposal' as const, value: 40_000, probability: 50 },
      { stage: 'negotiation' as const, value: 10_000, probability: 80 },
      { stage: 'won' as const, value: 99_000, probability: 100 },
    ];
    expect(groupExpected(deals)).toBe(101 + 20_000 + 8_000);
  });
});
