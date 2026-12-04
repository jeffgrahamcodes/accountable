/* The pipeline visual: one bar split by open stage in the stage colors, and each
   stage's value, count and expected revenue. Clicking it opens the board. */

import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import type { Dashboard } from '../api/types';
import { StageDot } from '../components/StageChip';
import { money, percent } from '../lib/format';
import { useStages } from '../lib/meta';
import styles from './Dashboard.module.css';

export function OpenPipeline({ rows }: { rows: Dashboard['open_by_stage'] }) {
  const { label } = useStages();
  const total = rows.reduce(
    (sum, r) => ({ count: sum.count + r.count, value: sum.value + r.value, expected: sum.expected + r.expected }),
    { count: 0, value: 0, expected: 0 },
  );
  return (
    <>
      <Link to="/pipeline" className={styles.segLink} aria-label="Open the board">
        <div className={styles.seg} data-testid="open-pipeline-bar">
          {rows
            .filter((r) => r.value > 0)
            .map((r) => {
              const share = total.value ? r.value / total.value : 0;
              return (
                <div
                  key={r.stage}
                  style={{ flex: r.value, background: `var(--stage-${r.stage})`, color: `var(--stage-${r.stage}-ink)` }}
                  title={`${label(r.stage)}: ${money(r.value)}, ${r.count} deals`}
                >
                  {share >= 0.1 ? percent(r.value, total.value) : ''}
                </div>
              );
            })}
        </div>
      </Link>
      <table className={styles.pipeTable}>
        <thead>
          <tr>
            <th>Stage</th>
            <th>Deals</th>
            <th>Value</th>
            <th>Expected</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.stage}>
              <td>
                <StageDot stage={r.stage} label={label(r.stage)} />
              </td>
              <td>{r.count}</td>
              <td>{money(r.value)}</td>
              <td>{money(r.expected)}</td>
            </tr>
          ))}
          <tr className={styles.total}>
            <td>All open</td>
            <td>{total.count}</td>
            <td>{money(total.value)}</td>
            <td>{money(total.expected)}</td>
          </tr>
        </tbody>
      </table>
    </>
  );
}

export function OpenTheBoard() {
  return (
    <Link to="/pipeline" className={styles.link}>
      Open the board
      <ChevronRight aria-hidden="true" />
    </Link>
  );
}
