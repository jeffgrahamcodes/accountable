/* Follow-ups grouped as Overdue, Today and Next 7 days, oldest first. Marking one
   done takes it off the list at once. */

import { Check } from 'lucide-react';
import { Checkbox } from 'radix-ui';
import { Link } from 'react-router';
import type { Dashboard, FollowUp } from '../api/types';
import { recordPath } from '../components/Timeline';
import { formatDate } from '../lib/format';
import { useToday } from '../lib/meta';
import styles from './Dashboard.module.css';

const GROUPS = [
  ['overdue', 'Overdue'],
  ['today', 'Today'],
  ['next', 'Next 7 days'],
] as const;

export function FollowUps({ groups, onDone }: { groups: Dashboard['follow_ups']; onDone: (item: FollowUp) => void }) {
  const today = useToday();
  const shown = GROUPS.filter(([key]) => groups[key].length > 0);
  if (shown.length === 0) return <p className={styles.fuEmpty}>No follow-ups due in the next 7 days.</p>;
  return (
    <div className={styles.fuList}>
      {shown.map(([key, title]) => (
        <section
          key={key}
          className={`${styles.fuGroup} ${key === 'overdue' ? styles.overdue : ''}`}
          aria-label={title}
        >
          <h3>
            {title} <span className={styles.n}>{groups[key].length}</span>
          </h3>
          <ul>
            {groups[key].map((item) => (
              <li key={item.id} className={styles.fu}>
                <Checkbox.Root
                  className="check"
                  checked={false}
                  onCheckedChange={() => onDone(item)}
                  aria-label={`Mark done: ${item.description}`}
                >
                  <Checkbox.Indicator>
                    <Check aria-hidden="true" />
                  </Checkbox.Indicator>
                </Checkbox.Root>
                <div>
                  <div className={styles.fuText}>{item.description}</div>
                  <div className={styles.fuRec}>
                    <Link to={recordPath(item.record)}>{item.record.name}</Link>
                  </div>
                </div>
                <span className={styles.fuDate}>
                  {key === 'today' ? 'Today' : formatDate(item.follow_up_date, today, { short: true })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
