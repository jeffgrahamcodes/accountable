import { QueryClientProvider, type QueryKey } from '@tanstack/react-query';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { Toaster } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubFetch } from '../test/render';
import {
  followUpPlace,
  useContact,
  useContacts,
  useDashboard,
  useDeal,
  useDeals,
  useDeleteActivity,
  useDeleteRecord,
  useLogActivity,
  useMarkFollowUpDone,
  useMeta,
  useOrganization,
  useOrganizations,
  usePipeline,
  useSaveContact,
  useSaveDeal,
  useSaveOrganization,
  useTimeline,
  useToggleFollowUp,
  useUpdateActivity,
  withFollowUpBack,
  withoutFollowUp,
} from './hooks';
import { makeQueryClient } from './queryClient';
import type { ActivityInput, ContactInput, Dashboard, DealInput, FollowUp, OrganizationInput } from './types';

afterEach(() => vi.unstubAllGlobals());

const item = (id: number, follow_up_date: string): FollowUp => ({
  id,
  type: 'call',
  description: `Follow-up ${id}`,
  follow_up_date,
  record: { kind: 'contact', id: 1, name: 'Dana Ruiz' },
});

const dashboard = (): Dashboard => ({
  today: '2026-12-03',
  summary: { overdue: 2, due: 2 },
  open_pipeline: { value: 0, count: 0 },
  expected_revenue: 0,
  won_this_month: { value: 0, count: 0 },
  win_rate: { won: 0, closed: 0, percent: null },
  months: [],
  funnel: [],
  open_by_stage: [],
  follow_ups: {
    overdue: [item(1, '2026-11-28'), item(2, '2026-12-01')],
    today: [item(3, '2026-12-03')],
    next: [item(4, '2026-12-07')],
  },
  recent: [],
});

const ids = (d: Dashboard) =>
  [d.follow_ups.overdue, d.follow_ups.today, d.follow_ups.next].map((g) => g.map((f) => f.id));

describe('undoing one follow-up marked done', () => {
  it('puts it back in its place, with the summary counts', () => {
    const before = dashboard();
    const place = followUpPlace(before, 1)!;
    const undone = withFollowUpBack(withoutFollowUp(before, 1), place);
    expect(ids(undone)).toEqual([[1, 2], [3], [4]]);
    expect(undone.summary).toEqual({ overdue: 2, due: 2 });
  });

  it('keeps the others marked done after it off the list', () => {
    const before = dashboard();
    const place = followUpPlace(before, 1)!;
    const both = withoutFollowUp(withoutFollowUp(before, 1), 2);
    // The first fails while the second is still waiting.
    const undone = withFollowUpBack(both, place);
    expect(ids(undone)).toEqual([[1], [3], [4]]);
    expect(undone.summary).toEqual({ overdue: 1, due: 2 });
  });

  it('changes nothing when the follow-up is already on the list, or was never on it', () => {
    const before = dashboard();
    expect(withFollowUpBack(before, followUpPlace(before, 3)!)).toBe(before);
    expect(followUpPlace(before, 99)).toBeNull();
  });
});

/* Renders hooks with the app's QueryClient, holding the given data, and the toaster. */
function renderWithClient<T>(hook: () => T, data: [QueryKey, unknown][] = []) {
  const client = makeQueryClient();
  // Data on screen stays fresh until a change marks it stale.
  client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, staleTime: Infinity } });
  for (const [key, value] of data) client.setQueryData(key, value);
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children, createElement(Toaster));
  return { client, ...renderHook(hook, { wrapper }) };
}

interface HeldRequest {
  method: string;
  path: string;
  body: unknown;
  reply: (status: number, body: unknown) => Promise<void>;
}

/* A fetch that holds every request until the test replies to it. */
function heldFetch(): HeldRequest[] {
  const requests: HeldRequest[] = [];
  const fetchMock = vi.fn(
    (input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((resolve) => {
        requests.push({
          method: init?.method ?? 'GET',
          path: String(input).replace(/^\/api/, ''),
          body: init?.body ? JSON.parse(String(init.body)) : undefined,
          reply: async (status, body) => {
            await act(async () => resolve(new Response(JSON.stringify(body), { status })));
          },
        });
      }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return requests;
}

const sent = (requests: HeldRequest[]) => requests.map((r) => `${r.method} ${r.path}`);

describe('reading', () => {
  const reads: [string, () => { data: unknown }, string][] = [
    ['meta', useMeta, '/meta'],
    ['the organizations', useOrganizations, '/organizations'],
    ['the contacts', useContacts, '/contacts'],
    ['the deals', useDeals, '/deals'],
    ['an organization', () => useOrganization(1), '/organizations/1'],
    ['a contact', () => useContact(10), '/contacts/10'],
    ['a deal', () => useDeal(5), '/deals/5'],
    ["an organization's timeline", () => useTimeline('organization', 1), '/organizations/1/timeline'],
    ["a deal's timeline", () => useTimeline('deal', 5), '/deals/5/timeline'],
    ['the pipeline', usePipeline, '/pipeline'],
    ['the dashboard', useDashboard, '/dashboard'],
  ];

  it.each(reads)('fetches %s from the API', async (_what, hook, path) => {
    const calls = stubFetch(() => ({ from: path }));
    const { result } = renderWithClient(hook);
    await waitFor(() => expect(result.current.data).toEqual({ from: path }));
    expect(calls).toEqual([{ method: 'GET', path, body: undefined }]);
  });

  it('fetches nothing for a record until it is wanted', () => {
    const calls = stubFetch();
    const { result } = renderWithClient(() => [
      useOrganization(1, false),
      useContact(10, false),
      useDeal(5, false),
      useTimeline('deal', 5, false),
    ]);
    expect(result.current.map((query) => query.fetchStatus)).toEqual(['idle', 'idle', 'idle', 'idle']);
    expect(calls).toEqual([]);
  });
});

describe('saving', () => {
  const organizationInput: OrganizationInput = { name: 'Calder Freight', website: null, industry: null, notes: null };
  const contactInput: ContactInput = {
    name: 'Dana Ruiz',
    email: null,
    phone: null,
    job_title: null,
    organization_id: 1,
    status: 'lead',
  };
  const dealInput: DealInput = {
    name: 'Harbor Point: renewal',
    organization_id: 1,
    contact_id: null,
    stage: 'new',
    value: 48_500,
    probability: 10,
    close_date: '2027-01-15',
  };

  /* Called while rendering: takes a save hook's result, and gives back a function that sends the input. */
  const sender =
    <Input>(mutation: { mutateAsync: (input: Input) => Promise<unknown> }, input: Input) =>
    () =>
      mutation.mutateAsync(input);

  it.each([
    ['a new organization', () => sender(useSaveOrganization(), organizationInput), 'POST /organizations'],
    ['an organization', () => sender(useSaveOrganization(1), organizationInput), 'PATCH /organizations/1'],
    ['a new contact', () => sender(useSaveContact(), contactInput), 'POST /contacts'],
    ['a contact', () => sender(useSaveContact(10), contactInput), 'PATCH /contacts/10'],
    ['a new deal', () => sender(useSaveDeal(), dealInput), 'POST /deals'],
    ['a deal', () => sender(useSaveDeal(5), dealInput), 'PATCH /deals/5'],
  ])('sends %s to the API', async (_what, hook, request) => {
    const calls = stubFetch();
    const { result } = renderWithClient(hook);
    await act(async () => {
      await result.current();
    });
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([request]);
  });

  it('logs, edits and deletes an activity', async () => {
    const calls = stubFetch();
    const { result } = renderWithClient(() => ({
      log: useLogActivity(),
      update: useUpdateActivity(),
      remove: useDeleteActivity(),
    }));
    const activity: ActivityInput = {
      type: 'call',
      contact_id: 10,
      description: 'Discovery call',
      occurred_at: '2026-12-03T15:00:00Z',
      follow_up_date: null,
    };
    await act(async () => {
      await result.current.log.mutateAsync(activity);
      await result.current.update.mutateAsync({ id: 5, patch: { description: 'Discovery call, booked a demo' } });
      await result.current.remove.mutateAsync(5);
    });
    expect(calls).toEqual([
      { method: 'POST', path: '/activities', body: activity },
      { method: 'PATCH', path: '/activities/5', body: { description: 'Discovery call, booked a demo' } },
      { method: 'DELETE', path: '/activities/5', body: undefined },
    ]);
  });

  it("deletes a record, then refetches everything but the record's own data", async () => {
    const calls = stubFetch();
    const { client, result } = renderWithClient(
      () => useDeleteRecord('contact', 10),
      [
        [['contacts'], []],
        [['contacts', 10], {}],
        [['contacts', 10, 'timeline'], []],
      ],
    );
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(calls).toEqual([{ method: 'DELETE', path: '/contacts/10', body: undefined }]);
    expect(client.getQueryState(['contacts'])?.isInvalidated).toBe(true);
    expect(client.getQueryState(['contacts', 10])?.isInvalidated).toBe(false);
    expect(client.getQueryState(['contacts', 10, 'timeline'])?.isInvalidated).toBe(false);
  });
});

describe('marking a follow-up done on the dashboard', () => {
  const renderDashboard = () =>
    renderWithClient(
      () => ({ dashboard: useDashboard().data!, markDone: useMarkFollowUpDone() }),
      [[['dashboard'], dashboard()]],
    );

  it('takes it off the list at once, then refetches the dashboard once it is saved', async () => {
    const requests = heldFetch();
    const { result } = renderDashboard();
    act(() => result.current.markDone.mutate(3));
    await waitFor(() => expect(ids(result.current.dashboard)).toEqual([[1, 2], [], [4]]));
    expect(result.current.dashboard.summary).toEqual({ overdue: 2, due: 1 });
    expect(requests).toMatchObject([{ method: 'PATCH', path: '/activities/3', body: { done: true } }]);

    await requests[0].reply(200, { id: 3, done: true });
    await waitFor(() => expect(sent(requests)).toEqual(['PATCH /activities/3', 'GET /dashboard']));
  });

  it('puts it back where it was if the save fails, and says why', async () => {
    const requests = heldFetch();
    const { result } = renderDashboard();
    act(() => result.current.markDone.mutate(1));
    await waitFor(() => expect(ids(result.current.dashboard)).toEqual([[2], [3], [4]]));

    await requests[0].reply(409, { message: 'That activity has changed.' });
    expect(await screen.findByText("Couldn't mark it done. That activity has changed.")).toBeInTheDocument();
    expect(ids(result.current.dashboard)).toEqual([[1, 2], [3], [4]]);
    expect(result.current.dashboard.summary).toEqual({ overdue: 2, due: 2 });
  });

  it('sends several one at a time, and refetches only when none is still waiting', async () => {
    const requests = heldFetch();
    const { result } = renderDashboard();
    act(() => {
      result.current.markDone.mutate(1);
      result.current.markDone.mutate(4);
    });
    await waitFor(() => expect(ids(result.current.dashboard)).toEqual([[2], [3], []]));
    expect(sent(requests)).toEqual(['PATCH /activities/1']);

    await requests[0].reply(200, { id: 1, done: true });
    await waitFor(() => expect(sent(requests)).toEqual(['PATCH /activities/1', 'PATCH /activities/4']));

    await requests[1].reply(200, { id: 4, done: true });
    await waitFor(() => expect(sent(requests)).toContain('GET /dashboard'));
    expect(sent(requests)).toEqual(['PATCH /activities/1', 'PATCH /activities/4', 'GET /dashboard']);
  });

  it('still says why a save failed when the dashboard has not loaded', async () => {
    const requests = heldFetch();
    const { client, result } = renderWithClient(useMarkFollowUpDone);
    act(() => result.current.mutate(3));
    await waitFor(() => expect(sent(requests)).toEqual(['PATCH /activities/3']));

    await requests[0].reply(409, { message: 'That activity has changed.' });
    expect(await screen.findByText("Couldn't mark it done. That activity has changed.")).toBeInTheDocument();
    expect(client.getQueryData(['dashboard'])).toBeUndefined();
  });
});

describe('ticking a follow-up in a timeline', () => {
  const renderTimeline = () =>
    renderWithClient(
      () => ({ timeline: useTimeline('contact', 10), toggle: useToggleFollowUp(5) }),
      [[['contacts', 10, 'timeline'], []]],
    );

  it('saves it, then refetches the timeline', async () => {
    const requests = heldFetch();
    const { result } = renderTimeline();
    act(() => result.current.toggle.mutate(true));
    await waitFor(() =>
      expect(requests).toMatchObject([{ method: 'PATCH', path: '/activities/5', body: { done: true } }]),
    );

    await requests[0].reply(200, { id: 5, done: true });
    await waitFor(() => expect(sent(requests)).toEqual(['PATCH /activities/5', 'GET /contacts/10/timeline']));
  });

  it('says why when the save fails', async () => {
    const requests = heldFetch();
    const { result } = renderTimeline();
    act(() => result.current.toggle.mutate(false));
    await waitFor(() => expect(requests).toHaveLength(1));

    await requests[0].reply(409, { message: 'That activity has changed.' });
    expect(await screen.findByText("Couldn't save that. That activity has changed.")).toBeInTheDocument();
  });
});
