/* Expected revenue in whole dollars: the same rule as backend/accountable/money.py.
   (value x probability + 50) / 100 with integer division, so halves round up. */

import type { Deal } from '../api/types';
import { isOpenStage } from '../api/types';

export function expected(value: number, probability: number): number {
  return Math.floor((value * probability + 50) / 100);
}

/** The sum of the open deals' expected revenue. */
export function groupExpected(deals: Pick<Deal, 'stage' | 'value' | 'probability'>[]): number {
  return deals.reduce((sum, d) => (isOpenStage(d.stage) ? sum + expected(d.value, d.probability) : sum), 0);
}
