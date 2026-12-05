/* The pipeline board (mockup C): one column per stage, and cards that can be
   dragged to any place in any column with dnd-kit's sortable pattern for several
   columns. While a card is dragged the others make way, leaving a gap where it
   will land, and a DragOverlay carries the lifted card. All the totals change
   the moment the card is dropped, before the server replies. */

import {
  type Announcements,
  closestCorners,
  defaultDropAnimationSideEffects,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  type DropAnimation,
  KeyboardSensor,
  PointerSensor,
  type UniqueIdentifier,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { Columns, Pipeline, StageKey } from '../api/types';
import { STAGE_KEYS } from '../api/types';
import { CountUp } from '../components/CountUp';
import { DealForm } from '../components/DealForm';
import { PageHeader } from '../components/PageHeader';
import { boardTotals, columnTotals, moveCard, placeOf, stageOf } from '../lib/board';
import { money } from '../lib/format';
import { useStages, useToday } from '../lib/meta';
import { useReducedMotion } from '../lib/motion';
import styles from './Board.module.css';
import { Column } from './Column';
import { CardView } from './DealCard';
import { useBoardMove } from './useBoardMove';

const dropAnimation: DropAnimation = {
  duration: 180,
  sideEffects: defaultDropAnimationSideEffects({ styles: { active: { opacity: '0.4' } } }),
};

function containerOf(columns: Columns, id: UniqueIdentifier): StageKey | null {
  if (typeof id === 'string' && id.startsWith('column-')) return id.slice('column-'.length) as StageKey;
  return stageOf(columns, Number(id));
}

export function Board({ pipeline }: { pipeline: Pipeline }) {
  const navigate = useNavigate();
  const stages = useStages();
  const today = useToday();
  const reduced = useReducedMotion();
  const move = useBoardMove();
  const [drag, setDrag] = useState<{ columns: Columns; activeId: number } | null>(null);
  // The board as dropped, held until the cached data has the move in it.
  const [settling, setSettling] = useState<Columns | null>(null);
  const [adding, setAdding] = useState<StageKey | 'any' | null>(null);
  const dragging = useRef(false);

  const committed = settling ?? pipeline.columns;
  const shown = drag?.columns ?? committed;
  const totals = useMemo(
    () =>
      Object.fromEntries(STAGE_KEYS.map((s) => [s, columnTotals(s, committed[s])])) as Record<
        StageKey,
        ReturnType<typeof columnTotals>
      >,
    [committed],
  );
  const board = useMemo(() => boardTotals(committed), [committed]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      // Space only, so Enter still opens the deal from a focused card.
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  );

  const nameOf = useCallback(
    (id: UniqueIdentifier) => {
      const stage = stageOf(committed, Number(id));
      return stage ? (committed[stage].find((d) => d.id === Number(id))?.name ?? 'the deal') : 'the deal';
    },
    [committed],
  );

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}.`,
    onDragOver: ({ active, over }) => {
      const stage = over && drag ? containerOf(drag.columns, over.id) : null;
      return stage ? `${nameOf(active.id)} is in ${stages.label(stage)}.` : undefined;
    },
    onDragEnd: ({ active, over }) => {
      const stage = over && drag ? containerOf(drag.columns, over.id) : null;
      return stage ? `Dropped ${nameOf(active.id)} in ${stages.label(stage)}.` : `Dropped ${nameOf(active.id)}.`;
    },
    onDragCancel: ({ active }) => `Moving ${nameOf(active.id)} was cancelled. It's back where it was.`,
  };

  const onOpen = useCallback(
    (id: number) => {
      if (!dragging.current) navigate(`/deals/${id}`);
    },
    [navigate],
  );
  const onAdd = useCallback((stage: StageKey) => setAdding(stage), []);

  const onDragStart = ({ active }: DragStartEvent) => {
    dragging.current = true;
    setDrag({ columns: committed, activeId: Number(active.id) });
  };

  // Moving into another column happens while dragging, so the cards there make way.
  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    setDrag((current) => {
      if (!current) return current;
      const from = containerOf(current.columns, active.id);
      const to = containerOf(current.columns, over.id);
      if (!from || !to || from === to) return current;
      const card = current.columns[from].find((d) => d.id === Number(active.id));
      if (!card) return current;
      const target = current.columns[to];
      let index = target.length;
      if (typeof over.id === 'number') {
        const overIndex = target.findIndex((d) => d.id === over.id);
        const translated = active.rect.current.translated;
        const below = translated ? translated.top > over.rect.top + over.rect.height / 2 : false;
        index = overIndex >= 0 ? overIndex + (below ? 1 : 0) : target.length;
      }
      return {
        ...current,
        columns: {
          ...current.columns,
          [from]: current.columns[from].filter((d) => d.id !== card.id),
          [to]: [...target.slice(0, index), card, ...target.slice(index)],
        },
      };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    requestAnimationFrame(() => {
      dragging.current = false;
    });
    const current = drag;
    setDrag(null);
    if (!current || !over) return;
    const activeId = current.activeId;
    const stage = containerOf(current.columns, over.id);
    let arranged = current.columns;
    if (stage && stage === containerOf(current.columns, active.id)) {
      const items = arranged[stage];
      const oldIndex = items.findIndex((d) => d.id === activeId);
      const newIndex = typeof over.id === 'number' ? items.findIndex((d) => d.id === over.id) : items.length - 1;
      if (oldIndex >= 0 && newIndex >= 0 && oldIndex !== newIndex) {
        arranged = { ...arranged, [stage]: arrayMove(items, oldIndex, newIndex) };
      }
    }
    const place = placeOf(arranged, activeId);
    const before = placeOf(committed, activeId);
    if (!place || (before && before.stage === place.stage && before.beforeId === place.beforeId)) return;
    setSettling(moveCard(committed, activeId, place.stage, place.beforeId, stages.rules));
    move.mutate({ id: activeId, stage: place.stage, beforeId: place.beforeId, onApplied: () => setSettling(null) });
  };

  const onDragCancel = () => {
    requestAnimationFrame(() => {
      dragging.current = false;
    });
    setDrag(null);
  };

  const active = drag
    ? (Object.values(drag.columns)
        .flat()
        .find((d) => d.id === drag.activeId) ?? null)
    : null;

  return (
    <div className={styles.page}>
      <PageHeader
        title="Pipeline"
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setAdding('any')}>
            <Plus aria-hidden="true" />
            Add deal
          </button>
        }
      >
        <p className={styles.sentence} data-testid="board-totals">
          <b>
            <CountUp value={board.count} format={String} />
          </b>{' '}
          open {board.count === 1 ? 'deal' : 'deals'} worth{' '}
          <b>
            <CountUp value={board.value} format={money} />
          </b>
          , with{' '}
          <b>
            <CountUp value={board.expected} format={money} />
          </b>{' '}
          expected.
        </p>
      </PageHeader>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
        accessibility={{
          announcements,
          screenReaderInstructions: {
            draggable:
              'To move a deal, press Space, then use the arrow keys, and press Space again to drop it. Escape cancels. Enter opens the deal.',
          },
        }}
      >
        <div className={styles.board} aria-label="Deals by stage" role="region">
          {STAGE_KEYS.map((stage) => (
            <Column
              key={stage}
              stage={stage}
              label={stages.label(stage)}
              deals={shown[stage]}
              totals={totals[stage]}
              today={today}
              onOpen={onOpen}
              onAdd={onAdd}
            />
          ))}
        </div>
        <DragOverlay dropAnimation={reduced ? null : dropAnimation}>
          {active ? <CardView deal={active} today={today} lifted /> : null}
        </DragOverlay>
      </DndContext>

      {adding ? (
        <DealForm defaults={adding === 'any' ? undefined : { stage: adding }} onClose={() => setAdding(null)} />
      ) : null}
    </div>
  );
}
