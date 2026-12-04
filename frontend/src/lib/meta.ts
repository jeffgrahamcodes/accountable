/* Today and the stages come from GET /api/meta, so the frontend has no second
   copy of the stages' labels and usual probabilities. The shell waits for meta
   before showing a page, so these always have data inside a page. */

import { useMemo } from 'react';
import { useMeta } from '../api/hooks';
import type { StageInfo, StageKey, Status } from '../api/types';
import type { StageRules } from './board';
import { browserToday } from './format';

export function useToday(): string {
  const { data } = useMeta();
  return data?.today ?? browserToday();
}

export interface Stages {
  list: StageInfo[];
  label: (key: StageKey) => string;
  probability: (key: StageKey) => number;
  rules: StageRules;
}

export function useStages(): Stages {
  const { data } = useMeta();
  return useMemo(() => buildStages(data?.stages ?? [], data?.today ?? browserToday()), [data]);
}

function buildStages(list: StageInfo[], today: string): Stages {
  const byKey = Object.fromEntries(list.map((s) => [s.key, s])) as Record<StageKey, StageInfo>;
  const probability = Object.fromEntries(list.map((s) => [s.key, s.probability])) as Record<StageKey, number>;
  return {
    list,
    label: (key) => byKey[key]?.label ?? key,
    probability: (key) => byKey[key]?.probability ?? 0,
    rules: { today, probability },
  };
}

export const STATUS_LABELS: Record<Status, string> = { lead: 'Lead', qualified: 'Qualified', customer: 'Customer' };
