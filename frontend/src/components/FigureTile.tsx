import type { ReactNode } from 'react';
import styles from './FigureTile.module.css';

/* A labelled figure: a white tile on the dashboard, or a plain block inside a panel. */
export function FigureTile({
  label,
  value,
  sub,
  plain = false,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  plain?: boolean;
}) {
  return (
    <div className={plain ? styles.plain : styles.tile} role="group" aria-label={label}>
      <div className={styles.label}>{label}</div>
      <div className={styles.value}>{value}</div>
      {sub ? <div className={styles.sub}>{sub}</div> : null}
    </div>
  );
}
