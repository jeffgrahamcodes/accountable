import { Briefcase, Building2, LayoutDashboard, SquareKanban, Users } from 'lucide-react';
import { NavLink } from 'react-router';
import styles from './Sidebar.module.css';
import { ThemeToggle } from './ThemeToggle';

const SECTIONS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/organizations', label: 'Organizations', icon: Building2, end: false },
  { to: '/contacts', label: 'Contacts', icon: Users, end: false },
  { to: '/deals', label: 'Deals', icon: Briefcase, end: false },
  { to: '/pipeline', label: 'Pipeline', icon: SquareKanban, end: false },
];

export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect x="2" y="4" width="24" height="5" rx="2.5" fill="var(--primary)" />
      <rect x="2" y="11.5" width="18" height="5" rx="2.5" fill="var(--secondary)" />
      <rect x="2" y="19" width="11" height="5" rx="2.5" fill="var(--tertiary)" />
    </svg>
  );
}

export function Sidebar() {
  return (
    <aside className={styles.side}>
      <div className={styles.inner}>
        <div className={styles.brand}>
          <Mark />
          <span className={styles.name}>Accountable</span>
        </div>
        <p className={styles.tagline}>
          Customers, deals and <span className={styles.nowrap}>follow-ups</span> in one place
        </p>
        <nav aria-label="Sections">
          <div className={styles.group}>Sales</div>
          {SECTIONS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => (isActive ? `${styles.item} ${styles.active}` : styles.item)}
            >
              <Icon aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <ThemeToggle className={`${styles.item} ${styles.toggle}`} />
      </div>
    </aside>
  );
}
