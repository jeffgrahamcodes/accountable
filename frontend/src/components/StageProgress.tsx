import type { CSSProperties } from 'react';
import type { StageKey } from '../api/types';
import { useStages } from '../lib/meta';
import styles from './Chips.module.css';

/* The six stages, showing how far a deal has come. For display only. */
export function StageProgress({ stage }: { stage: StageKey }) {
  const { list } = useStages();
  const closedLost = stage === 'lost';
  const index = list.findIndex((s) => s.key === stage);
  return (
    <ol className={styles.progress} aria-label="Stage">
      {list.map((s, i) => {
        const reached = closedLost ? s.key === 'lost' : i <= index && s.key !== 'lost';
        const style = { '--stage-color': `var(--stage-${s.key})` } as CSSProperties;
        return (
          <li
            key={s.key}
            className={`${styles.step} ${reached ? styles.reached : ''}`}
            style={{ ...style, listStyle: 'none' }}
            aria-current={s.key === stage ? 'step' : undefined}
          >
            <span className={styles.bar} />
            {s.label}
          </li>
        );
      })}
    </ol>
  );
}
