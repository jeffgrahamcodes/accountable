/* The 10 newest timeline entries, in two columns of five, each linking to its
   record, with who logged it or moved the deal after its time. */

import type { TimelineEntry } from '../api/types';
import { EntryIcon, EntryText, EntryWhen, entryKindLabel, RecordLink } from '../components/Timeline';
import styles from './Dashboard.module.css';

export function RecentActivity({ entries }: { entries: TimelineEntry[] }) {
  if (entries.length === 0) {
    return <p className={styles.fuEmpty}>No activity yet. Log a call, email or note to start the timeline.</p>;
  }
  return (
    <ol className={styles.acts} aria-label="Recent activity">
      {entries.map((entry) => (
        <li key={entry.key} className={styles.act}>
          <EntryIcon entry={entry} />
          <div style={{ minWidth: 0 }}>
            <div className={styles.actText}>
              <EntryText entry={entry} />
            </div>
            <div className={styles.actMeta}>
              {entryKindLabel(entry)} <RecordLink record={entry.record} />
            </div>
          </div>
          <EntryWhen entry={entry} />
        </li>
      ))}
    </ol>
  );
}
