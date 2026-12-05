import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Meta } from '../api/types';
import { META } from '../test/render';
import { STATUS_LABELS, useStages, useToday } from './meta';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/* Renders a hook with GET /api/meta already answered, or still waiting when meta is null. */
function renderWithMeta<T>(hook: () => T, meta: Meta | null) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const neverAnswers = () => new Promise<Response>(() => {});
  if (meta) client.setQueryData(['meta'], meta);
  else vi.stubGlobal('fetch', vi.fn(neverAnswers));
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(hook, { wrapper }).result.current;
}

describe('the stages', () => {
  it('come from the server, in order, with their labels and usual probabilities', () => {
    const stages = renderWithMeta(useStages, META);
    expect(stages.list.map((s) => s.label)).toEqual(['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost']);
    expect(stages.label('negotiation')).toBe('Negotiation');
    expect(stages.probability('proposal')).toBe(50);
    expect(stages.rules).toEqual({
      today: '2026-12-03',
      probability: { new: 10, qualified: 25, proposal: 50, negotiation: 75, won: 100, lost: 0 },
    });
  });

  it('fall back to the stage key and no probability before the server answers', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 20, 9, 0));
    const stages = renderWithMeta(useStages, null);
    expect(stages.list).toEqual([]);
    expect(stages.label('won')).toBe('won');
    expect(stages.probability('won')).toBe(0);
    expect(stages.rules.today).toBe('2026-11-20');
  });
});

describe('today', () => {
  it("is the server's today", () => {
    expect(renderWithMeta(useToday, { ...META, today: '2027-01-04' })).toBe('2027-01-04');
  });

  it("is the browser's date until the server answers", () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 20, 9, 0));
    expect(renderWithMeta(useToday, null)).toBe('2026-11-20');
  });
});

describe('contact statuses', () => {
  it('are labelled Lead, Qualified and Customer', () => {
    expect(Object.values(STATUS_LABELS)).toEqual(['Lead', 'Qualified', 'Customer']);
  });
});
