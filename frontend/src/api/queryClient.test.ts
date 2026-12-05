import { MutationObserver, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { endSession } from '../lib/auth';
import { ApiError } from './client';
import { forgetOnSessionEnd, makeQueryClient } from './queryClient';

afterEach(() => vi.unstubAllGlobals());

const CACHED: QueryKey[] = [
  ['organizations'],
  ['contacts'],
  ['contacts', 10],
  ['contacts', 10, 'timeline'],
  ['contacts', 100],
];

function withCachedQueries(): QueryClient {
  const client = makeQueryClient();
  for (const key of CACHED) client.setQueryData(key, []);
  return client;
}

const staleKeys = (client: QueryClient) =>
  CACHED.filter((key) => client.getQueryState(key)?.isInvalidated).map((key) => JSON.stringify(key));

function change(client: QueryClient, mutationFn: () => Promise<unknown>, meta?: Record<string, unknown>) {
  return new MutationObserver(client, { mutationFn, meta }).mutate();
}

const saved = async () => 'saved';

describe('after a change', () => {
  it('marks every query stale, so whatever is on screen refetches', async () => {
    const client = withCachedQueries();
    await change(client, saved);
    expect(staleKeys(client)).toEqual(CACHED.map((key) => JSON.stringify(key)));
  });

  it("leaves a deleted record's own queries alone, since they would only fail now", async () => {
    const client = withCachedQueries();
    await change(client, saved, { deletes: ['contacts', 10] });
    expect(staleKeys(client)).toEqual(['["organizations"]', '["contacts"]', '["contacts",100]']);
  });

  it('leaves the refetch to an instant change, which waits for others of its kind', async () => {
    const client = withCachedQueries();
    await change(client, saved, { instant: true });
    expect(staleKeys(client)).toEqual([]);
  });

  it('marks nothing stale when the change fails', async () => {
    const client = withCachedQueries();
    const refused = () => Promise.reject(new ApiError(409, 'That activity has changed.'));
    await expect(change(client, refused)).rejects.toThrow('That activity has changed.');
    expect(staleKeys(client)).toEqual([]);
  });
});

/* The server-down flag lasts until the page is refreshed, so each of these starts from fresh modules. */
describe('failed requests', () => {
  async function freshApp() {
    vi.resetModules();
    const client = await import('./client');
    const { makeQueryClient: make } = await import('./queryClient');
    const serverDown = renderHook(() => client.useServerDown()).result;
    return { api: client.api, queryClient: make(), serverDown };
  }

  function stubFetchFailing(failure: () => Promise<Response>) {
    const fetchMock = vi.fn(failure);
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  const networkDown = () => Promise.reject(new TypeError('Failed to fetch'));
  const notFound = async () => new Response(JSON.stringify({ message: 'No deal with that id' }), { status: 404 });

  it("are retried twice when the server can't be reached, then the app shows the server-down message", async () => {
    const fetchMock = stubFetchFailing(networkDown);
    const { api, queryClient, serverDown } = await freshApp();
    // Fake timers for the 400ms between tries, so the test stays well under a second.
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    try {
      const meta = queryClient.fetchQuery({ queryKey: ['meta'], queryFn: () => api.get('/meta') });
      const failed = expect(meta).rejects.toThrow("Can't reach the Accountable server.");
      await vi.advanceTimersByTimeAsync(800);
      await failed;
    } finally {
      vi.useRealTimers();
    }
    expect(fetchMock).toHaveBeenCalledTimes(3);
    await vi.waitFor(() => expect(serverDown.current).toBe(true));
  });

  it("are not retried for a change, which also shows the server-down message when the server can't be reached", async () => {
    const fetchMock = stubFetchFailing(networkDown);
    const { api, queryClient, serverDown } = await freshApp();
    const save = change(queryClient, () => api.post('/organizations', { name: 'Calder Freight' }));
    await expect(save).rejects.toThrow("Can't reach the Accountable server.");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(serverDown.current).toBe(true));
  });

  it('are not retried on a 401, which ends the session instead', async () => {
    const fetchMock = stubFetchFailing(
      async () => new Response(JSON.stringify({ message: 'Sign in to continue.' }), { status: 401 }),
    );
    const { api, queryClient, serverDown } = await freshApp();
    const meta = queryClient.fetchQuery({ queryKey: ['meta'], queryFn: () => api.get('/meta') });
    await expect(meta).rejects.toThrow('Sign in to continue.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(serverDown.current).toBe(false);
  });

  it('are not retried when the server answers with an error, which does not mean it is down', async () => {
    const fetchMock = stubFetchFailing(notFound);
    const { api, queryClient, serverDown } = await freshApp();
    const deal = queryClient.fetchQuery({ queryKey: ['deals', 999], queryFn: () => api.get('/deals/999') });
    await expect(deal).rejects.toThrow('No deal with that id');
    await expect(change(queryClient, () => api.delete('/deals/999'))).rejects.toThrow('No deal with that id');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(serverDown.current).toBe(false);
  });
});

describe('when the session ends', () => {
  it("drops every query and every change, so the next person never sees the last one's data", () => {
    const client = withCachedQueries();
    const stop = forgetOnSessionEnd(client);
    void change(client, () => new Promise(() => {})).catch(() => {});
    expect(client.getMutationCache().getAll()).toHaveLength(1);

    endSession(null);
    expect(client.getQueryCache().getAll()).toEqual([]);
    expect(client.getMutationCache().getAll()).toEqual([]);
    stop();
  });

  it('leaves the cache alone once told to stop', () => {
    const client = withCachedQueries();
    forgetOnSessionEnd(client)();
    endSession(null);
    expect(client.getQueryCache().getAll()).toHaveLength(CACHED.length);
  });
});
