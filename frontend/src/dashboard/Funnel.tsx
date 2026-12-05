/* How much value reaches each stage: left-aligned bars in the stage colors, each
   with its share of the first. Open deals and deals closed in the last 12 months. */

import type { Dashboard } from '../api/types';
import { StageDot } from '../components/StageChip';
import { money, percent, plural } from '../lib/format';
import { useStages } from '../lib/meta';
import styles from './Dashboard.module.css';

export function Funnel({ rows }: { rows: Dashboard['funnel'] }) {
  const { label } = useStages();
  const first = rows[0]?.value ?? 0;
  return (
    <div data-testid="funnel">
      {rows.map((row) => (
        <div
          key={row.stage}
          className={styles.fnRow}
          title={`${label(row.stage)}: ${money(row.value)}, ${plural(row.count, 'deal')}`}
        >
          <div className={styles.fnTop}>
            <span className={styles.fnName}>
              <StageDot stage={row.stage} />
              {label(row.stage)} <span className={styles.fnCount}>{plural(row.count, 'deal')}</span>
            </span>
            <span className="mono">{money(row.value)}</span>
          </div>
          <div className={styles.fnTrack}>
            <div>
              <div
                className={styles.fnBar}
                style={{ width: first ? `${(row.value / first) * 100}%` : 0, background: `var(--stage-${row.stage})` }}
              />
            </div>
            <span className={styles.fnShare}>{percent(row.value, first)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
