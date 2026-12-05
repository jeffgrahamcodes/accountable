import { Unplug } from 'lucide-react';
import styles from './ServerDown.module.css';

export function ServerDown() {
  return (
    <div className={styles.wrap} role="alert">
      <Unplug aria-hidden="true" className={styles.icon} />
      <p className={styles.text}>Can't reach the Accountable server. Check your internet connection, then refresh.</p>
    </div>
  );
}
