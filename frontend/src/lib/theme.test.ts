import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const root = document.documentElement;
const KEY = 'accountable.theme';

/* The device's light or dark setting, which can switch while the page is open. */
function fakeDevice(dark: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    matches: dark,
    media: '(prefers-color-scheme: dark)',
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  };
  vi.stubGlobal('matchMedia', () => query);
  return {
    switchTo(nowDark: boolean) {
      query.matches = nowDark;
      listeners.forEach((listener) => listener());
    },
  };
}

/* A fresh copy of lib/theme, as when a page opens, on a device in light or dark mode. */
async function openPage({ dark = false, saved }: { dark?: boolean; saved?: string } = {}) {
  if (saved !== undefined) localStorage.setItem(KEY, saved);
  const device = fakeDevice(dark);
  vi.resetModules();
  const theme = await import('./theme');
  const shown = renderHook(() => theme.useThemeChoice()).result;
  return { theme, device, shown };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the saved choice', () => {
  it('is System when nothing is saved', async () => {
    const { shown } = await openPage();
    expect(shown.current).toBe('system');
  });

  it.each(['light', 'dark'])('is %s when %s is saved', async (saved) => {
    const { shown } = await openPage({ saved });
    expect(shown.current).toBe(saved);
  });

  it('is System for an unknown value', async () => {
    const { shown } = await openPage({ saved: 'sepia' });
    expect(shown.current).toBe('system');
  });

  it('is System when storage cannot be read', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Storage is turned off', 'SecurityError');
    });
    const { shown } = await openPage();
    expect(shown.current).toBe('system');
  });
});

describe('choosing', () => {
  it.each([
    ['light', false, 'light'],
    ['dark', false, 'dark'],
    ['system', true, 'dark'],
    ['system', false, 'light'],
  ] as const)('%s on a device in dark mode: %s, shows %s, and saves the choice', async (choice, dark, mode) => {
    const { theme, shown } = await openPage({ dark });
    act(() => theme.chooseTheme(choice));
    expect(root).toHaveAttribute('data-theme', mode);
    expect(localStorage.getItem(KEY)).toBe(choice);
    expect(shown.current).toBe(choice);
  });

  it('drops the early color scheme index.html set, so tokens.css sets it for each mode', async () => {
    const { theme } = await openPage();
    root.style.colorScheme = 'dark';
    theme.chooseTheme('light');
    expect(root.style.colorScheme).toBe('');
  });

  it('turns transitions off until the next frame, so every color changes at once', async () => {
    const { theme } = await openPage();
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) => frames.push(frame));
    theme.chooseTheme('dark');
    expect(root).toHaveAttribute('data-theme-switching');
    frames.forEach((frame) => frame(0));
    expect(root).not.toHaveAttribute('data-theme-switching');
  });

  it('still switches, and holds the choice for this visit, when storage fails', async () => {
    const { theme, shown } = await openPage();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage is turned off', 'SecurityError');
    });
    act(() => theme.chooseTheme('dark'));
    expect(root).toHaveAttribute('data-theme', 'dark');
    expect(shown.current).toBe('dark');
  });
});

describe('System', () => {
  it('follows the device when it switches, at once', async () => {
    const { theme, device } = await openPage({ dark: false });
    theme.chooseTheme('system');
    expect(root).toHaveAttribute('data-theme', 'light');
    device.switchTo(true);
    expect(root).toHaveAttribute('data-theme', 'dark');
    device.switchTo(false);
    expect(root).toHaveAttribute('data-theme', 'light');
  });

  it('is followed even before anything is chosen, as the default', async () => {
    const { device } = await openPage({ dark: false });
    device.switchTo(true);
    expect(root).toHaveAttribute('data-theme', 'dark');
  });

  it('stops following the device once Light or Dark is chosen', async () => {
    const { theme, device } = await openPage({ dark: false });
    theme.chooseTheme('light');
    device.switchTo(true);
    expect(root).toHaveAttribute('data-theme', 'light');
  });
});
