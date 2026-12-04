import type { StageKey } from '../api/types';
import { useStages } from '../lib/meta';
import styles from './Chips.module.css';

/* A stage as a filled pill, or as a colored dot and text where a fill would be too heavy. */
export function StageChip({ stage, variant = 'pill' }: { stage: StageKey; variant?: 'pill' | 'dot' }) {
  const { label } = useStages();
  if (variant === 'dot') return <StageDot stage={stage} label={label(stage)} />;
  return <span className={`${styles.chip} ${styles[stage]}`}>{label(stage)}</span>;
}

export function StageDot({ stage, label }: { stage: StageKey; label?: string }) {
  return (
    <span className={styles.dotted}>
      <i className={`${styles.dot} ${styles[stage]}`} aria-hidden="true" />
      {label}
    </span>
  );
}
