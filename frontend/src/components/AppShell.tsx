import { Outlet } from 'react-router';
import { useMeta } from '../api/hooks';
import { useServerDown } from '../api/client';
import styles from './AppShell.module.css';
import { ServerDown } from './ServerDown';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

export function AppShell() {
  const serverDown = useServerDown();
  const meta = useMeta();
  let content = null;
  if (serverDown) content = <ServerDown />;
  else if (meta.data) content = <Outlet />;
  return (
    <div className={styles.shell}>
      <Sidebar />
      <main className={styles.main}>
        <TopBar />
        {content}
      </main>
    </div>
  );
}
