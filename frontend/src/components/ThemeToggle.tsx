/* Switches between light and dark mode. It names the mode it switches to. */

import { Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { currentTheme, setTheme } from '../lib/theme';

export function ThemeToggle({ className }: { className?: string }) {
  const [theme, setShownTheme] = useState(currentTheme);
  const next = theme === 'dark' ? 'light' : 'dark';
  const Icon = next === 'dark' ? Moon : Sun;

  function switchTheme() {
    setTheme(next);
    setShownTheme(next);
  }

  return (
    <button type="button" className={className} onClick={switchTheme}>
      <Icon aria-hidden="true" />
      <span>{next === 'dark' ? 'Dark mode' : 'Light mode'}</span>
    </button>
  );
}
