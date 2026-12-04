/* Moving a card between columns, and the column and board totals. Plain functions,
   so the board's riskiest logic is unit-tested apart from the drag handlers. */

import type { Columns, Deal, StageKey } from '../api/types';
import { isOpenStage, STAGE_KEYS } from '../api/types';
import { expected } from './expected';

export interface StageRules {
  today: string;
  probability: Record<StageKey, number>;
}

export function stageOf(columns: Columns, dealId: number): StageKey | null {
  for (const stage of STAGE_KEYS) {
    if (columns[stage].some((d) => d.id === dealId)) return stage;
  }
  return null;
}

/** The card's new look after a stage change, as the backend will save it. */
export function withStage(deal: Deal, stage: StageKey, rules: StageRules): Deal {
  if (deal.stage === stage) return deal;
  const probability = rules.probability[stage];
  const close_date = isOpenStage(stage) ? deal.close_date : rules.today;
  return {
    ...deal,
    stage,
    probability,
    close_date,
    expected_revenue: expected(deal.value, probability),
    late: isOpenStage(stage) && close_date < rules.today,
  };
}

/** Take a card out of wherever it is and put it in a stage's column: just above
    the card beforeId, at the bottom when beforeId is null, or at `fallback` (the
    bottom by default) when the card beforeId isn't in the column. */
function placeCard(
  columns: Columns,
  card: Deal,
  stage: StageKey,
  beforeId: number | null,
  fallback?: number,
): Columns {
  const from = stageOf(columns, card.id);
  const next: Columns = from ? { ...columns, [from]: columns[from].filter((d) => d.id !== card.id) } : { ...columns };
  const target = [...next[stage]];
  const index = beforeId === null ? target.length : target.findIndex((d) => d.id === beforeId);
  const at = index >= 0 ? index : Math.min(fallback ?? target.length, target.length);
  target.splice(at, 0, card);
  next[stage] = target;
  return next;
}

/** Move a card to a stage, just above the card beforeId, or to the bottom when it's null. */
export function moveCard(
  columns: Columns,
  dealId: number,
  stage: StageKey,
  beforeId: number | null,
  rules: StageRules,
): Columns {
  const from = stageOf(columns, dealId);
  if (!from) return columns;
  const card = columns[from].find((d) => d.id === dealId)!;
  return placeCard(columns, withStage(card, stage, rules), stage, beforeId);
}

/** Where a card was before a move, so the move can be undone on its own. */
export interface CardPlace {
  card: Deal;
  stage: StageKey;
  beforeId: number | null;
  index: number;
}

export function cardPlace(columns: Columns, dealId: number): CardPlace | null {
  const stage = stageOf(columns, dealId);
  if (!stage) return null;
  const index = columns[stage].findIndex((d) => d.id === dealId);
  return { card: columns[stage][index], stage, beforeId: columns[stage][index + 1]?.id ?? null, index };
}

/** Undo one move: the card goes back to its old place, as it was, and every other
    card stays where it is now. If the card it sat above has since moved away, it
    goes back to its old position in the column. */
export function putBack(columns: Columns, place: CardPlace): Columns {
  return placeCard(columns, place.card, place.stage, place.beforeId, place.index);
}

/** Where a card sits: its stage and the card below it (null at the bottom). */
export function placeOf(columns: Columns, dealId: number): { stage: StageKey; beforeId: number | null } | null {
  const stage = stageOf(columns, dealId);
  if (!stage) return null;
  const column = columns[stage];
  const index = column.findIndex((d) => d.id === dealId);
  return { stage, beforeId: column[index + 1]?.id ?? null };
}

export interface Totals {
  count: number;
  value: number;
  expected: number;
}

/** A column's count and value, and for an open column its expected revenue. */
export function columnTotals(stage: StageKey, deals: Deal[]): Totals {
  const value = deals.reduce((sum, d) => sum + d.value, 0);
  const exp = isOpenStage(stage) ? deals.reduce((sum, d) => sum + expected(d.value, d.probability), 0) : 0;
  return { count: deals.length, value, expected: exp };
}

/** The board's totals: the open deals only. */
export function boardTotals(columns: Columns): Totals {
  return STAGE_KEYS.filter(isOpenStage).reduce<Totals>(
    (sum, stage) => {
      const t = columnTotals(stage, columns[stage]);
      return { count: sum.count + t.count, value: sum.value + t.value, expected: sum.expected + t.expected };
    },
    { count: 0, value: 0, expected: 0 },
  );
}
