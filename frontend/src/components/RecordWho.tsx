/* Who added a record and who last changed it, under a record page's header
   (decision 9). The sample data has no author. */

import type { Who } from '../api/types';
import styles from './RecordWho.module.css';

export function RecordWho({ who }: { who: Who }) {
  return (
    <p className={styles.who}>
      {who.added_by ? `Added by ${who.added_by}.` : 'Added with the sample data.'}
      {who.changed_by ? ` Last changed by ${who.changed_by}.` : null}
    </p>
  );
}
