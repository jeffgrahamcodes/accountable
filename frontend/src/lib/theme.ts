/* Light or dark mode. The mode is the data-theme attribute on <html>, which
   index.html sets from the saved choice before the app loads, so the attribute
   is the one place to read it from. */

export type Theme = 'light' | 'dark';

// index.html reads the saved choice under the same key.
export const THEME_KEY = 'accountable.theme';

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export function setTheme(theme: Theme): void {
  const root = document.documentElement;
  // Buttons and links fade their colors, but a switch should change every color at once.
  root.setAttribute('data-theme-switching', '');
  if (theme === 'dark') root.setAttribute('data-theme', 'dark');
  else root.removeAttribute('data-theme');
  // index.html's early color-scheme would otherwise outlast a switch back to light.
  root.style.removeProperty('color-scheme');
  // Reading the layout applies the new colors now, while transitions are still off.
  void document.body.offsetHeight;
  requestAnimationFrame(() => root.removeAttribute('data-theme-switching'));
  save(theme);
}

function save(theme: Theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage can be turned off. The mode still changes, for this visit.
  }
}
