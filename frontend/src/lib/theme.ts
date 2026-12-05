/* Light, Dark or System (theme.md, decision 12). The choice is saved in local
   storage, and anything else there, or storage that can't be read, means
   System. The page's mode is the data-theme attribute on <html>, always light
   or dark: index.html sets it before the app loads, so a dark page never shows
   light first, and this module keeps it in step with the choice and, under
   System, with the device as it switches. */

import { useSyncExternalStore } from 'react';

export type Mode = 'light' | 'dark';
export type ThemeChoice = Mode | 'system';

// index.html reads the saved choice under the same key.
export const THEME_KEY = 'accountable.theme';
const DEVICE_DARK = '(prefers-color-scheme: dark)';

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === 'light' || value === 'dark' || value === 'system';
}

/** A choice storage couldn't keep, which lasts for this visit. */
let unsaved: ThemeChoice | null = null;
const subscribers = new Set<() => void>();

function currentChoice(): ThemeChoice {
  if (unsaved) return unsaved;
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system';
  }
}

export function modeFor(theme: ThemeChoice): Mode {
  if (theme !== 'system') return theme;
  return window.matchMedia(DEVICE_DARK).matches ? 'dark' : 'light';
}

function show(mode: Mode) {
  const root = document.documentElement;
  // Buttons and links fade their colors, but a switch should change every color at once.
  root.setAttribute('data-theme-switching', '');
  root.setAttribute('data-theme', mode);
  // tokens.css sets color-scheme for each mode. index.html's early one would outlast a switch.
  root.style.removeProperty('color-scheme');
  // Reading the layout applies the new colors now, while transitions are still off.
  void document.body.offsetHeight;
  requestAnimationFrame(() => root.removeAttribute('data-theme-switching'));
}

function save(theme: ThemeChoice) {
  try {
    localStorage.setItem(THEME_KEY, theme);
    unsaved = null;
  } catch {
    // Storage can be turned off. The choice still holds, for this visit.
    unsaved = theme;
  }
}

export function chooseTheme(theme: ThemeChoice): void {
  save(theme);
  show(modeFor(theme));
  subscribers.forEach((subscriber) => subscriber());
}

// Under System, the page switches with the device, at once and without a refresh.
window.matchMedia(DEVICE_DARK).addEventListener('change', () => {
  if (currentChoice() === 'system') show(modeFor('system'));
});

function subscribe(subscriber: () => void) {
  subscribers.add(subscriber);
  return () => subscribers.delete(subscriber);
}

/** The current choice, for the menu. */
export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(subscribe, currentChoice);
}
