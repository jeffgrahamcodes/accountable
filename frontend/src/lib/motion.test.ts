import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useReducedMotion } from './motion';

/* The system's reduce-motion setting, which the test can change as a person
   would in their settings. It counts who is listening for changes. */
class ReduceMotionSetting extends EventTarget {
  readonly media = '(prefers-reduced-motion: reduce)';
  onchange = null;
  listeners = 0;

  constructor(public matches: boolean) {
    super();
  }

  addListener() {}
  removeListener() {}

  override addEventListener(type: string, listener: EventListenerOrEventListenerObject | null) {
    this.listeners += 1;
    super.addEventListener(type, listener);
  }

  override removeEventListener(type: string, listener: EventListenerOrEventListenerObject | null) {
    this.listeners -= 1;
    super.removeEventListener(type, listener);
  }

  change(matches: boolean) {
    this.matches = matches;
    this.dispatchEvent(new Event('change'));
  }
}

function systemSetting(reduce: boolean) {
  const setting = new ReduceMotionSetting(reduce);
  vi.spyOn(window, 'matchMedia').mockReturnValue(setting);
  return setting;
}

afterEach(() => vi.restoreAllMocks());

describe('useReducedMotion', () => {
  it('is off when the system setting is off', () => {
    systemSetting(false);
    expect(renderHook(() => useReducedMotion()).result.current).toBe(false);
  });

  it('is on when the system setting is on', () => {
    systemSetting(true);
    expect(renderHook(() => useReducedMotion()).result.current).toBe(true);
  });

  it('follows the setting when it changes', () => {
    const setting = systemSetting(false);
    const { result } = renderHook(() => useReducedMotion());
    act(() => setting.change(true));
    expect(result.current).toBe(true);
    act(() => setting.change(false));
    expect(result.current).toBe(false);
  });

  it('stops listening once nothing uses it', () => {
    const setting = systemSetting(false);
    const { unmount } = renderHook(() => useReducedMotion());
    expect(setting.listeners).toBe(1);
    unmount();
    expect(setting.listeners).toBe(0);
  });
});
