import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import { memo, useMemo } from 'react';
import type { Deal, StageKey } from '../api/types';
import { isOpenStage } from '../api/types';
import { CountUp } from '../components/CountUp';
import { StageDot } from '../components/StageChip';
import type { Totals } from '../lib/board';
import { money } from '../lib/format';
import styles from './Board.module.css';
import { DealCard } from './DealCard';

export const columnId = (stage: StageKey) => `column-${stage}`;

interface Props {
  stage: StageKey;
  label: string;
  deals: Deal[];
  totals: Totals;
  today: string;
  onOpen: (id: number) => void;
  onAdd: (stage: StageKey) => void;
}

export const Column = memo(function Column({ stage, label, deals, totals, today, onOpen, onAdd }: Props) {
  const { setNodeRef, isOver } = useDroppable({ id: columnId(stage) });
  const ids = useMemo(() => deals.map((d) => d.id), [deals]);
  return (
    <section className={styles.column} aria-labelledby={`${columnId(stage)}-title`} data-stage={stage}>
      <header className={styles.columnHead}>
        <div className={styles.columnTitle}>
          <StageDot stage={stage} />
          <h2 id={`${columnId(stage)}-title`}>{label}</h2>
          <span className={styles.columnCount}>
            <CountUp value={totals.count} format={String} />
          </span>
          <button type="button" className="icon-btn" aria-label={`Add deal at ${label}`} onClick={() => onAdd(stage)}>
            <Plus aria-hidden="true" />
          </button>
        </div>
        <div className={styles.columnFigures}>
          <div className={styles.columnValue} data-testid="column-value">
            <CountUp value={totals.value} format={money} />
          </div>
          <div className={styles.columnExpected}>
            {isOpenStage(stage) ? (
              <>
                <span className="mono" data-testid="column-expected">
                  <CountUp value={totals.expected} format={money} />
                </span>{' '}
                expected
              </>
            ) : (
              'Last 30 days'
            )}
          </div>
        </div>
      </header>
      <SortableContext id={columnId(stage)} items={ids} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className={isOver && deals.length === 0 ? `${styles.cards} ${styles.over}` : styles.cards}
        >
          {deals.map((deal) => (
            <DealCard key={deal.id} deal={deal} today={today} onOpen={onOpen} />
          ))}
          {deals.length === 0 ? <p className={styles.empty}>No deals at this stage.</p> : null}
        </div>
      </SortableContext>
    </section>
  );
});
