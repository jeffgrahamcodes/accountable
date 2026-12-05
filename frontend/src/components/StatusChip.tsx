import type { Status } from '../api/types';
import { STATUS_LABELS } from '../lib/meta';
import styles from './Chips.module.css';

const CLASS: Record<Status, string> = {
  lead: styles.lead,
  qualified: styles.statusQualified,
  customer: styles.customer,
};

/* Contact statuses warm up from Coral to Sea Green. */
export function StatusChip({ status }: { status: Status }) {
  return <span className={`${styles.chip} ${CLASS[status]}`}>{STATUS_LABELS[status]}</span>;
}
