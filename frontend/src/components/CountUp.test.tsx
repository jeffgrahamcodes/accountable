import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { money } from '../lib/format';
import { CountUp } from './CountUp';

// Fake timers drive requestAnimationFrame and performance.now() too, so the test sets the pace.
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function renderCount(value: number) {
  const { container, rerender } = render(<CountUp value={value} format={money} />);
  return {
    text: () => container.textContent,
    shown: () => Number(container.textContent?.replace(/[$,]/g, '')),
    change: (next: number) => rerender(<CountUp value={next} format={money} />),
  };
}

const wait = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

describe('CountUp', () => {
  it('shows its value through the format it is given', () => {
    const count = renderCount(48_500);
    expect(count.text()).toBe('$48,500');
  });

  it('counts to a new value over a moment, moving in the same frame as the change', () => {
    const count = renderCount(1_000);
    count.change(2_000);
    const first = count.shown();
    expect(first).toBeGreaterThan(1_000);
    expect(first).toBeLessThan(2_000);

    wait(150);
    expect(count.shown()).toBeGreaterThan(first);
    expect(count.shown()).toBeLessThan(2_000);

    wait(400);
    expect(count.text()).toBe('$2,000');
  });

  it('counts on from the figure it shows when the value changes again mid-count', () => {
    const count = renderCount(1_000);
    count.change(2_000);
    wait(150);
    const midway = count.shown();

    count.change(1_500);
    expect(count.shown()).toBeLessThan(midway);
    expect(count.shown()).toBeGreaterThan(1_500);

    wait(500);
    expect(count.text()).toBe('$1,500');
  });

  it('changes at once with the reduce-motion setting on', () => {
    const matchMedia = window.matchMedia;
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      ...matchMedia(query),
      matches: query === '(prefers-reduced-motion: reduce)',
    }));
    const count = renderCount(1_000);
    count.change(2_000);
    expect(count.text()).toBe('$2,000');
  });
});
