/* The top bar above every page (shell.md): the search box at its left, and your
   initials, which open your menu, at its right. */

import { SearchBox } from './SearchBox';
import styles from './TopBar.module.css';
import { UserMenu } from './UserMenu';

export function TopBar() {
  return (
    <header className={styles.bar}>
      <SearchBox />
      <UserMenu />
    </header>
  );
}
