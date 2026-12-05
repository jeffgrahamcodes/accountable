import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JO, PRIYA, signInAs, testSession, TOM } from '../test/render';
import {
  accessToken,
  endSession,
  onSessionEnd,
  type Person,
  SESSION_ENDED,
  SESSION_KEY,
  SIGN_IN_UNREACHABLE,
  signIn,
  signOut,
  TOO_MANY_TRIES,
  useEndMessage,
  useSession,
  WRONG_PASSWORD,
} from './auth';

const AUTH = 'https://supabase.test/auth/v1';
const NOW = new Date(2026, 11, 3, 15, 0).getTime();
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/* Supabase Auth's reply to signing in or renewing: the nth token pair for this person. */
function tokens(n: number, person: Person = PRIYA) {
  return {
    access_token: `access-${n}`,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: `refresh-${n}`,
    user: {
      id: person.id,
      aud: 'authenticated',
      email: person.email,
      user_metadata: person.name ? { display_name: person.name, email_verified: true } : { email_verified: true },
    },
  };
}

const json = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status });
const offline = async (): Promise<Response> => {
  throw new TypeError('Failed to fetch');
};

/* Supabase Auth answering each request in turn, recording what was sent. */
function stubAuth(...replies: (() => Promise<Response>)[]) {
  const sent: { url: string; body: unknown; headers: Record<string, string> }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      sent.push({
        url: String(input),
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
        headers: init?.headers as Record<string, string>,
      });
      const reply = replies.shift();
      return reply ? reply() : new Response(null, { status: 204 });
    }),
  );
  return sent;
}

/* A reply the test sends when it's ready. */
function held() {
  let answer: (reply: Response) => void = () => {};
  const reply = new Promise<Response>((resolve) => {
    answer = resolve;
  });
  return { reply: () => reply, answer };
}

const saved = () => JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');

/* The clock and timers faked at NOW, signed out with the real timer cleared first. */
function fakeClock() {
  endSession(null);
  vi.useFakeTimers({ now: NOW, toFake: ['setTimeout', 'clearTimeout', 'Date'], shouldClearNativeTimers: true });
}

afterEach(() => {
  endSession(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('signing in', () => {
  it('sends the email and password with the publishable key, and keeps the session', async () => {
    fakeClock();
    const sent = stubAuth(json(200, tokens(1)));
    const session = renderHook(() => useSession()).result;

    await act(() => signIn('priya@accountable.example', 'stand-in-password'));

    expect(sent).toEqual([
      {
        url: `${AUTH}/token?grant_type=password`,
        body: { email: 'priya@accountable.example', password: 'stand-in-password' },
        headers: { apikey: 'sb_publishable_test', 'Content-Type': 'application/json' },
      },
    ]);
    const expected = { access_token: 'access-1', refresh_token: 'refresh-1', expires_at: NOW + HOUR, person: PRIYA };
    expect(session.current).toEqual(expected);
    expect(saved()).toEqual(expected);
  });

  it('gives someone with no display name no name', async () => {
    stubAuth(json(200, tokens(1, JO)));
    await signIn('jo@accountable.example', 'stand-in-password');
    expect(saved().person).toEqual({ id: JO.id, email: 'jo@accountable.example', name: null });
  });

  it.each([
    [
      'a wrong email or password',
      json(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login' }),
      WRONG_PASSWORD,
    ],
    ['too many tries', json(429, { code: 429, error_code: 'over_request_rate_limit' }), TOO_MANY_TRIES],
    ['no connection', offline, SIGN_IN_UNREACHABLE],
    ['Supabase failing', json(503, { message: 'Service unavailable' }), SIGN_IN_UNREACHABLE],
    ['a reply without a session', json(200, { access_token: 'access-1' }), SIGN_IN_UNREACHABLE],
  ])('fails with its message for %s, and stays signed out', async (_case, reply, message) => {
    endSession(null);
    stubAuth(reply);
    await expect(signIn('priya@accountable.example', 'wrong')).rejects.toThrow(message);
    expect(renderHook(() => useSession()).result.current).toBeNull();
    expect(saved()).toBeNull();
  });
});

describe('renewing the access token', () => {
  it('renews a minute before it expires, and keeps the new session', async () => {
    fakeClock();
    const sent = stubAuth(json(200, tokens(1)), json(200, tokens(2)));
    await signIn('priya@accountable.example', 'stand-in-password');

    await vi.advanceTimersByTimeAsync(HOUR - MINUTE - 1);
    expect(sent).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);

    expect(sent[1]).toMatchObject({
      url: `${AUTH}/token?grant_type=refresh_token`,
      body: { refresh_token: 'refresh-1' },
    });
    expect(saved()).toMatchObject({
      access_token: 'access-2',
      refresh_token: 'refresh-2',
      expires_at: NOW + 2 * HOUR - MINUTE,
    });
    expect(await accessToken()).toBe('access-2');
  });

  it('renews on time even when the clock is frozen, as in the end-to-end tests', async () => {
    endSession(null);
    vi.useFakeTimers({ now: NOW, toFake: ['setTimeout', 'clearTimeout'], shouldClearNativeTimers: true });
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
    const sent = stubAuth(json(200, { ...tokens(1), expires_in: 61 }), json(200, tokens(2)));
    await signIn('priya@accountable.example', 'stand-in-password');

    await vi.advanceTimersByTimeAsync(999);
    expect(sent).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);

    expect(sent[1]).toMatchObject({ body: { refresh_token: 'refresh-1' } });
    expect(saved()).toMatchObject({ access_token: 'access-2', expires_at: NOW + HOUR });
  });

  it('makes requests wait for a renewal in flight, which is sent once', async () => {
    fakeClock();
    const renewal = held();
    const sent = stubAuth(json(200, tokens(1)), renewal.reply);
    await signIn('priya@accountable.example', 'stand-in-password');
    await vi.advanceTimersByTimeAsync(HOUR - MINUTE);

    const waiting = Promise.all([accessToken(), accessToken()]);
    renewal.answer(new Response(JSON.stringify(tokens(2)), { status: 200 }));

    expect(await waiting).toEqual(['access-2', 'access-2']);
    expect(sent.filter((s) => s.url.endsWith('refresh_token'))).toHaveLength(1);
  });

  it('ends the session with its message when the token cannot be renewed', async () => {
    fakeClock();
    stubAuth(json(200, tokens(1)), json(400, { code: 400, error_code: 'refresh_token_not_found' }));
    await signIn('priya@accountable.example', 'stand-in-password');
    const hook = renderHook(() => ({ session: useSession(), message: useEndMessage() })).result;

    await act(() => vi.advanceTimersByTimeAsync(HOUR - MINUTE));

    expect(hook.current).toEqual({ session: null, message: SESSION_ENDED });
    expect(saved()).toBeNull();
    expect(await accessToken()).toBeNull();
  });

  it('keeps the session when Supabase cannot be reached for a moment, and tries again', async () => {
    fakeClock();
    const sent = stubAuth(json(200, tokens(1)), offline, json(200, tokens(2)));
    await signIn('priya@accountable.example', 'stand-in-password');

    await vi.advanceTimersByTimeAsync(HOUR - MINUTE);
    expect(saved()).toMatchObject({ access_token: 'access-1' });
    await vi.advanceTimersByTimeAsync(15_000);

    expect(sent).toHaveLength(3);
    expect(saved()).toMatchObject({ access_token: 'access-2' });
  });

  it('never hands out an expired token while Supabase cannot be reached, and keeps the session', async () => {
    fakeClock();
    stubAuth(json(200, tokens(1)), offline, offline, json(200, tokens(2)));
    await signIn('priya@accountable.example', 'stand-in-password');
    await vi.advanceTimersByTimeAsync(HOUR - MINUTE);
    vi.setSystemTime(NOW + HOUR); // expired before the renewal is tried again

    await expect(accessToken()).rejects.toThrow(SIGN_IN_UNREACHABLE);
    expect(saved()).toMatchObject({ access_token: 'access-1' });

    await vi.advanceTimersByTimeAsync(15_000);
    expect(await accessToken()).toBe('access-2');
  });

  it('ignores a renewal that arrives after signing out', async () => {
    fakeClock();
    const renewal = held();
    stubAuth(json(200, tokens(1)), renewal.reply);
    await signIn('priya@accountable.example', 'stand-in-password');
    await vi.advanceTimersByTimeAsync(HOUR - MINUTE);

    await signOut();
    renewal.answer(new Response(JSON.stringify(tokens(2)), { status: 200 }));
    await vi.advanceTimersByTimeAsync(0);

    expect(saved()).toBeNull();
    expect(await accessToken()).toBeNull();
  });
});

describe('opening the app', () => {
  /* The page loading afresh with this in local storage. */
  async function openWith(stored: string) {
    localStorage.setItem(SESSION_KEY, stored);
    vi.resetModules();
    return import('./auth');
  }

  it('renews a token that has already expired before any request goes out', async () => {
    fakeClock();
    const sent = stubAuth(json(200, tokens(2)));
    const opened = await openWith(JSON.stringify(testSession(PRIYA, { expires_at: NOW - MINUTE })));

    expect(await opened.accessToken()).toBe('access-2');
    expect(sent.map((s) => s.url)).toEqual([`${AUTH}/token?grant_type=refresh_token`]);
    opened.endSession(null);
  });

  it('uses a token that is still good without renewing it', async () => {
    fakeClock();
    const sent = stubAuth();
    const opened = await openWith(JSON.stringify(testSession(PRIYA, { expires_at: NOW + HOUR })));
    expect(await opened.accessToken()).toBe(testSession(PRIYA).access_token);
    expect(sent).toEqual([]);
    opened.endSession(null);
  });

  it.each([
    ['nothing saved', 'null'],
    ['something that is not JSON', '{'],
    ['a session missing its person', JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_at: NOW })],
  ])('counts %s as signed out', async (_case, stored) => {
    const sent = stubAuth();
    const opened = await openWith(stored);
    expect(renderHook(() => opened.useSession()).result.current).toBeNull();
    expect(await opened.accessToken()).toBeNull();
    expect(sent).toEqual([]);
  });
});

describe('other tabs', () => {
  it('signing in or renewing in another tab does the same here', () => {
    endSession(null);
    const session = renderHook(() => useSession()).result;
    const ended = vi.fn();
    const stop = onSessionEnd(ended);

    act(() => signInAs(testSession(TOM)));
    expect(session.current?.person).toEqual(TOM);
    act(() => signInAs(testSession(TOM, { access_token: 'renewed' })));
    expect(session.current?.access_token).toBe('renewed');
    expect(ended).not.toHaveBeenCalled();
    stop();
  });

  it('signing out in another tab signs out here, dropping what the app held', () => {
    const session = renderHook(() => ({ session: useSession(), message: useEndMessage() })).result;
    const ended = vi.fn();
    const stop = onSessionEnd(ended);

    act(() => {
      localStorage.removeItem(SESSION_KEY);
      window.dispatchEvent(new StorageEvent('storage', { key: SESSION_KEY }));
    });
    expect(session.current).toEqual({ session: null, message: null });
    expect(ended).toHaveBeenCalledOnce();
    stop();
  });

  it("someone else signing in in another tab drops the last person's data first", () => {
    const ended = vi.fn();
    const stop = onSessionEnd(ended);
    act(() => signInAs(testSession(TOM)));
    expect(ended).toHaveBeenCalledOnce();
    stop();
  });

  it('ignores changes to other keys', () => {
    const session = renderHook(() => useSession()).result;
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'accountable.theme' })));
    expect(session.current?.person).toEqual(PRIYA);
  });
});

describe('signing out', () => {
  it('ends the session at Supabase, forgets it here and drops what the app held', async () => {
    const sent = stubAuth();
    const session = renderHook(() => ({ session: useSession(), message: useEndMessage() })).result;
    const ended = vi.fn();
    const stop = onSessionEnd(ended);

    await act(() => signOut());

    expect(sent).toEqual([
      {
        url: `${AUTH}/logout?scope=local`,
        body: undefined,
        headers: {
          apikey: 'sb_publishable_test',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${testSession(PRIYA).access_token}`,
        },
      },
    ]);
    expect(session.current).toEqual({ session: null, message: null });
    expect(saved()).toBeNull();
    expect(ended).toHaveBeenCalledOnce();
    stop();
  });

  it('signs out here even when Supabase cannot be reached', async () => {
    stubAuth(offline);
    await signOut();
    expect(await accessToken()).toBeNull();
    await signOut();
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("drops what the app held before the screen changes, so the last person's data never shows again", () => {
    const seen: string[] = [];
    renderHook(() => seen.push(useSession() ? 'signed in' : 'signed out'));
    const stop = onSessionEnd(() => seen.push('data dropped'));
    act(() => endSession(null));
    expect(seen).toEqual(['signed in', 'data dropped', 'signed out']);
    stop();
  });
});
