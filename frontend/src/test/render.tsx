/* Renders a component with a QueryClient already holding the data it needs,
   so nothing is fetched unless the test means it to be. */

import { QueryClient, QueryClientProvider, type QueryKey } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import type { Activity, Contact, Deal, Meta, Organization } from '../api/types';

export const META: Meta = {
  today: '2026-12-03',
  now: '2026-12-03T20:00:00Z',
  stages: [
    { key: 'new', label: 'New', probability: 10, open: true },
    { key: 'qualified', label: 'Qualified', probability: 25, open: true },
    { key: 'proposal', label: 'Proposal', probability: 50, open: true },
    { key: 'negotiation', label: 'Negotiation', probability: 75, open: true },
    { key: 'won', label: 'Won', probability: 100, open: false },
    { key: 'lost', label: 'Lost', probability: 0, open: false },
  ],
};

export function organization(id: number, name: string, extra: Partial<Organization> = {}): Organization {
  return {
    id,
    name,
    website: null,
    industry: 'Logistics',
    notes: null,
    contact_count: 0,
    deal_count: 0,
    open_deal_count: 0,
    open_value: 0,
    ...extra,
  };
}

export function contact(
  id: number,
  name: string,
  organizationId: number | null,
  extra: Partial<Contact> = {},
): Contact {
  return {
    id,
    name,
    email: null,
    phone: null,
    job_title: 'Operations Director',
    organization_id: organizationId,
    organization_name: null,
    status: 'lead',
    deal_count: 0,
    activity_count: 0,
    ...extra,
  };
}

export function deal(id: number, name: string, organizationId: number, extra: Partial<Deal> = {}): Deal {
  return {
    id,
    name,
    organization_id: organizationId,
    organization_name: 'Harbor Point',
    contact_id: null,
    contact_name: null,
    stage: 'new',
    value: 12_000,
    probability: 10,
    close_date: '2027-01-15',
    position: id,
    expected_revenue: 1_200,
    late: false,
    ...extra,
  };
}

export function activity(id: number, description: string, extra: Partial<Activity> = {}): Activity {
  return {
    id,
    type: 'note',
    contact_id: null,
    deal_id: null,
    description,
    occurred_at: '2026-12-01T15:00:00Z',
    follow_up_date: null,
    done: false,
    follow_up_state: null,
    ...extra,
  };
}

export function renderWithData(ui: ReactElement, data: [QueryKey, unknown][] = []) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } },
  });
  client.setQueryData(['meta'], META);
  for (const [key, value] of data) client.setQueryData(key, value);
  const result = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...result, client };
}

/* A fetch that answers every request with the given body, and records what was sent. */
export function stubFetch(
  reply: (path: string, body: unknown) => unknown = (_p, body) => ({ id: 99, ...(body as object) }),
) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).replace(/^\/api/, '');
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method: init?.method ?? 'GET', path, body });
    return new Response(JSON.stringify(reply(path, body)), {
      status: init?.method === 'POST' ? 201 : 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}
