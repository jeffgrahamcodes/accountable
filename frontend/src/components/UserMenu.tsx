/* The menu under your initials (shell.md): your name and email, the theme
   (Light, Dark or System) and Sign out. A Radix dropdown menu, so it opens on a
   click, Enter or Space, the arrow keys move through it, and Escape, a click
   outside or a choice closes it. */

import { Check, LogOut, Monitor, Moon, Sun } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { signOut, useSession } from '../lib/auth';
import { personInitials } from '../lib/format';
import { chooseTheme, isThemeChoice, type ThemeChoice, useThemeChoice } from '../lib/theme';
import styles from './UserMenu.module.css';

const THEMES: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

export function UserMenu() {
  const session = useSession();
  const theme = useThemeChoice();
  if (!session) return null;
  const { person } = session;

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className={styles.initials} aria-label={`Your menu: ${person.name ?? person.email}`}>
        {personInitials(person)}
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="end" sideOffset={8} className={styles.menu}>
        <div className={styles.who}>
          <p className={styles.name}>{person.name ?? person.email}</p>
          {person.name ? <p className={styles.email}>{person.email}</p> : null}
        </div>
        <DropdownMenu.Separator className={styles.rule} />
        <DropdownMenu.Label className={styles.label}>Theme</DropdownMenu.Label>
        <DropdownMenu.RadioGroup
          value={theme}
          onValueChange={(value) => {
            if (isThemeChoice(value)) chooseTheme(value);
          }}
        >
          {THEMES.map(({ value, label, icon: Icon }) => (
            <DropdownMenu.RadioItem key={value} value={value} className={styles.item}>
              <Icon aria-hidden="true" className={styles.icon} />
              {label}
              <DropdownMenu.ItemIndicator className={styles.check}>
                <Check aria-hidden="true" />
              </DropdownMenu.ItemIndicator>
            </DropdownMenu.RadioItem>
          ))}
        </DropdownMenu.RadioGroup>
        <DropdownMenu.Separator className={styles.rule} />
        <DropdownMenu.Item className={styles.item} onSelect={() => void signOut()}>
          <LogOut aria-hidden="true" className={styles.icon} />
          Sign out
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
}
