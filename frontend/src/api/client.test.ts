import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { endSession, SESSION_KEY, SIGN_IN_UNREACHABLE, useEndMessage, useSession } from '../lib/auth';
import { PRIYA, signInAs, stubFetch, testSession, TOM } from '../test/render';
import { api, ApiError, errorMessage, markServerDown, ServerUnreachableError, useServerDown } from './client';

afterEach(() => vi.unstubAllGlobals());

const UNREACHABLE = "Can't reach the Accountable server. Check your internet connection, then refresh.";

/* A fetch that answers every request with this status and body text. */
function replyWith(status: number, body: string | null) {
  const answer = async () => new Response(body, { status });
  vi.stubGlobal('fetch', vi.fn(answer));
}

describe('a request', () => {
  it('reads the JSON reply', async () => {
    stubFetch(() => [{ id: 1, name: 'Harbor Point Logistics' }]);
    await expect(api.get('/organizations')).resolves.toEqual([{ id: 1, name: 'Harbor Point Logistics' }]);
  });

  it('sends its body as JSON to the API', async () => {
    const calls = stubFetch();
    await api.patch('/contacts/10', { status: 'customer' });
    await api.post('/activities/5/done');
    expect(calls).toEqual([
      { method: 'PATCH', path: '/contacts/10', body: { status: 'customer' } },
      { method: 'POST', path: '/activities/5/done', body: {} },
    ]);
    const [, init] = vi.mocked(fetch).mock.calls[0];
    expect(init?.headers).toEqual({
      Authorization: `Bearer ${testSession(PRIYA).access_token}`,
      'Content-Type': 'application/json',
    });
  });

  it('gives nothing back for an empty reply', async () => {
    replyWith(204, null);
    await expect(api.delete('/deals/5')).resolves.toBeUndefined();
  });

  it("fails with the backend's message and field messages", async () => {
    replyWith(422, JSON.stringify({ message: 'Check the highlighted fields', fields: { name: 'Enter a name' } }));
    const error = await api.post('/organizations', { name: '' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 422,
      message: 'Check the highlighted fields',
      fields: { name: 'Enter a name' },
    });
  });

  it('fails with no field messages when the backend gives none', async () => {
    replyWith(404, JSON.stringify({ message: 'No deal with that id' }));
    await expect(api.get('/deals/999')).rejects.toMatchObject({ status: 404, fields: {} });
  });

  it("fails as the server can't be reached when the network is down", async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const error = await api.get('/meta').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ServerUnreachableError);
    expect(errorMessage(error)).toBe(UNREACHABLE);
  });

  it.each([
    ['a reply that is not JSON, such as a proxy error page', 502, '<html>Bad gateway</html>'],
    ['an error without the API error shape', 500, JSON.stringify({ detail: 'Internal Server Error' })],
  ])("fails as the server can't be reached for %s", async (_case, status, body) => {
    replyWith(status, body);
    await expect(api.get('/meta')).rejects.toBeInstanceOf(ServerUnreachableError);
  });
});

describe('error messages', () => {
  it("are the error's own message, or a general one", () => {
    expect(errorMessage(new ApiError(409, 'An organization with that name already exists'))).toBe(
      'An organization with that name already exists',
    );
    expect(errorMessage('not an error')).toBe('Something went wrong. Try again.');
  });
});

describe('the server-down flag', () => {
  it('stays off until the server is found unreachable, then stays on', () => {
    const { result } = renderHook(() => useServerDown());
    expect(result.current).toBe(false);
    act(() => markServerDown());
    expect(result.current).toBe(true);
    act(() => markServerDown());
    expect(result.current).toBe(true);
  });
});

describe('the session', () => {
  it("sends the signed-in person's access token with every request", async () => {
    stubFetch(() => []);
    signInAs(testSession(TOM));
    await api.get('/organizations');
    await api.delete('/deals/5');
    const sent = vi.mocked(fetch).mock.calls.map(([, init]) => (init?.headers as Record<string, string>).Authorization);
    expect(sent).toEqual([`Bearer ${testSession(TOM).access_token}`, `Bearer ${testSession(TOM).access_token}`]);
  });

  it('sends nothing while signed out', async () => {
    const calls = stubFetch();
    endSession(null);
    await expect(api.get('/organizations')).rejects.toMatchObject({ status: 401, message: 'Sign in to continue.' });
    expect(calls).toEqual([]);
  });

  it('ends the session on a 401, with its message, and stops there', async () => {
    replyWith(401, JSON.stringify({ message: 'Sign in to continue.' }));
    const session = renderHook(() => ({ session: useSession(), message: useEndMessage() })).result;
    const error = await api.get('/organizations').catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 401, message: 'Sign in to continue.' });
    expect(session.current).toEqual({ session: null, message: 'Sign in to continue.' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('ends the session on a 401 without the error shape too', async () => {
    replyWith(401, 'Unauthorized');
    await expect(api.get('/organizations')).rejects.toMatchObject({ status: 401, message: 'Sign in to continue.' });
    expect(renderHook(() => useSession()).result.current).toBeNull();
  });

  it.each([
    ['the token was renewed', testSession(PRIYA, { access_token: 'renewed' })],
    ['someone else signed in', testSession(TOM)],
  ])('keeps the session when a 401 arrives after %s', async (_case, next) => {
    let answer: (reply: Response) => void = () => {};
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))),
    );
    const session = renderHook(() => useSession()).result;
    const request = api.get('/organizations').catch((e: unknown) => e);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());

    act(() => signInAs(next));
    answer(new Response(JSON.stringify({ message: 'Sign in to continue.' }), { status: 401 }));

    expect(await request).toMatchObject({ status: 401 });
    expect(session.current).toEqual(next);
    expect(JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null')).toEqual(next);
  });

  it("sends nothing with an expired token while Supabase can't be reached to renew it, and keeps the session", async () => {
    const expired = testSession(PRIYA, { expires_at: Date.now() - 60_000 });
    // Supabase can't be reached, but the API can, and would refuse the expired token.
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes('/auth/v1/')) throw new TypeError('Failed to fetch');
      return new Response(JSON.stringify({ message: 'Sign in to continue.' }), { status: 401 });
    });
    vi.stubGlobal('fetch', fetchMock);
    act(() => signInAs(expired));

    const error = await api.get('/organizations').catch((e: unknown) => e);

    expect(errorMessage(error)).toBe(SIGN_IN_UNREACHABLE);
    expect(fetchMock.mock.calls.filter(([input]) => String(input).startsWith('/api'))).toEqual([]);
    expect(renderHook(() => useSession()).result.current).toEqual(expired);
    endSession(null); // stops the renewal waiting to try again
  });

  it("keeps the session when the backend can't check sign-ins for a moment", async () => {
    const message = "Can't check your sign-in just now. Try again in a moment.";
    replyWith(503, JSON.stringify({ message }));
    await expect(api.get('/organizations')).rejects.toMatchObject({ status: 503, message });
    expect(renderHook(() => useSession()).result.current?.person).toEqual(PRIYA);
  });
});
