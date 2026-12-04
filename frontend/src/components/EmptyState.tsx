import type { ReactNode } from 'react';
import styles from './EmptyState.module.css';

/* Empty states are in the serif, in italic. */
export function EmptyState({ children, compact = false }: { children: ReactNode; compact?: boolean }) {
  return <div className={compact ? `${styles.empty} ${styles.compact}` : styles.empty}>{children}</div>;
}
