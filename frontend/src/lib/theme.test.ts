import { afterEach, describe, expect, it, vi } from 'vitest';
import { currentTheme, setTheme, THEME_KEY } from './theme';

const root = document.documentElement;

afterEach(() => vi.restoreAllMocks());

describe('currentTheme', () => {
  it('is light unless the page is in dark mode', () => {
    expect(currentTheme()).toBe('light');
    root.setAttribute('data-theme', 'dark');
    expect(currentTheme()).toBe('dark');
  });
});

describe('setTheme', () => {
  it('switches the page to dark mode and saves the choice', () => {
    setTheme('dark');
    expect(root).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
  });

  it('switches back to light mode, dropping the early color scheme index.html set', () => {
    root.setAttribute('data-theme', 'dark');
    root.style.colorScheme = 'dark';
    setTheme('light');
    expect(root).not.toHaveAttribute('data-theme');
    expect(root.style.colorScheme).toBe('');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
  });

  it('turns transitions off until the next frame, so every color changes at once', () => {
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) => frames.push(frame));
    setTheme('dark');
    expect(root).toHaveAttribute('data-theme-switching');
    frames.forEach((frame) => frame(0));
    expect(root).not.toHaveAttribute('data-theme-switching');
  });

  it('still switches the page when the choice cannot be saved', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage is turned off', 'SecurityError');
    });
    expect(() => setTheme('dark')).not.toThrow();
    expect(root).toHaveAttribute('data-theme', 'dark');
  });
});
