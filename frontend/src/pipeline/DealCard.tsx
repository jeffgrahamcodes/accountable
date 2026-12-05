/* A card on the board: the organization, the deal name and the value; the
   probability as a thin bar in the stage color; the close date, the Late label
   when late, and the main contact's initials. */

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { type CSSProperties, type KeyboardEvent, memo, useMemo } from 'react';
import type { Deal } from '../api/types';
import { LateLabel } from '../components/LateLabel';
import { formatDate, initials, money } from '../lib/format';
import styles from './Board.module.css';

interface ViewProps {
  deal: Deal;
  today: string;
  lifted?: boolean;
}

export const CardView = memo(function CardView({ deal, today, lifted = false }: ViewProps) {
  const meter = { '--fill': `var(--stage-${deal.stage})`, width: `${deal.probability}%` } as CSSProperties;
  return (
    <div className={lifted ? `${styles.card} ${styles.lifted}` : styles.card}>
      <div className={styles.cardOrg}>{deal.organization_name}</div>
      <div className={styles.cardName}>{deal.name}</div>
      <div className={styles.cardValue}>{money(deal.value)}</div>
      <div className={styles.meter} title={`Probability ${deal.probability}%`}>
        <div className={styles.track}>
          <i style={meter} />
        </div>
        <span className="mono">{deal.probability}%</span>
      </div>
      <div className={styles.cardFoot}>
        <span className={deal.late ? styles.lateDate : undefined}>
          {formatDate(deal.close_date, today, { short: true })}
        </span>
        {deal.late ? <LateLabel /> : null}
        {deal.contact_name ? (
          <span className={styles.avatar} title={`Main contact: ${deal.contact_name}`}>
            {initials(deal.contact_name)}
          </span>
        ) : null}
      </div>
    </div>
  );
});

interface Props {
  deal: Deal;
  today: string;
  onOpen: (id: number) => void;
}

/* The sortable card. A click opens the deal, and so does Enter on a focused card;
   the pointer starts a drag only after 5px of movement, and the keyboard on Space. */
export const DealCard = memo(function DealCard({ deal, today, onOpen }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: deal.id,
    data: { stage: deal.stage },
    // The dropped card slides into place with the DragOverlay. Animating the
    // other cards' layout change after a drop made the card below the dragged
    // one slide in from above its column, so they just sit in place.
    animateLayoutChanges: () => false,
  });
  // Every card re-renders when a drag starts or ends. Building its contents only
  // when the deal changes keeps that to one element per card, which matters at
  // full volume in development, where React records a stack for each element.
  const content = useMemo(() => <CardView deal={deal} today={today} />, [deal, today]);
  const label = useMemo(() => `${deal.name}, ${deal.organization_name}, ${money(deal.value)}`, [deal]);
  const style: CSSProperties = { transform: CSS.Translate.toString(transform), transition };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    listeners?.onKeyDown?.(event);
    if (event.key === 'Enter' && !event.defaultPrevented) onOpen(deal.id);
  };
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={isDragging ? `${styles.slot} ${styles.placeholder}` : styles.slot}
      data-deal-id={deal.id}
      {...attributes}
      {...listeners}
      // dnd-kit's attributes already make the card a focusable button; said here too, so the markup shows it.
      role="button"
      tabIndex={0}
      aria-roledescription="deal card"
      aria-label={label}
      onKeyDown={onKeyDown}
      onClick={() => onOpen(deal.id)}
    >
      {content}
    </div>
  );
});
