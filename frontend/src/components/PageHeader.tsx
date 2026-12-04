import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import styles from './PageHeader.module.css';

interface Props {
  title: ReactNode;
  summary?: ReactNode;
  actions?: ReactNode;
  /** A link back to the section, above a record page's title. */
  crumb?: { to: string; label: string };
  children?: ReactNode;
}

/* The page title with its main action on the right, and an optional serif summary line. */
export function PageHeader({ title, summary, actions, crumb, children }: Props) {
  return (
    <header className={styles.head}>
      <div className={styles.text}>
        {crumb ? (
          <Link className={styles.crumb} to={crumb.to}>
            <ChevronLeft aria-hidden="true" />
            {crumb.label}
          </Link>
        ) : null}
        <h1 className={styles.title}>{title}</h1>
        {summary ? <p className={styles.summary}>{summary}</p> : null}
        {children}
      </div>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </header>
  );
}
