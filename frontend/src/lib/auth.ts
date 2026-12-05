/* The session (docs/specs/auth.md): signing in and out with Supabase Auth's REST
   API, keeping the session in local storage, renewing the access token a minute
   before it expires, and sharing the session with the other tabs.

   The expiry is worked out from the browser's own time when a token arrives, so
   a browser whose clock is wrong, or frozen as in the end-to-end tests, still
   renews on time. */

import { useSyncExternalStore } from 'react';

export interface Person {
  id: string;
  email: string;
  /** The display name in their Supabase user metadata, or null when they have none. */
  name: string | null;
}

export interface Session {
  access_token: string;
  refresh_token: string;
  /** Milliseconds since the epoch, by the browser's clock. */
  expires_at: number;
  person: Person;
}

export const SESSION_KEY = 'accountable.session';
export const SESSION_ENDED = 'Your session has ended. Sign in again.';
export const WRONG_PASSWORD = "That email and password don't match an account.";
export const TOO_MANY_TRIES = 'Too many tries. Wait a few minutes, then try again.';
export const SIGN_IN_UNREACHABLE = "Can't reach the sign-in service. Check your internet connection, then try again.";

const SUPABASE_URL = __SUPABASE_URL__.replace(/\/+$/, '');
const PUBLISHABLE_KEY = __SUPABASE_PUBLISHABLE_KEY__;
const RENEW_EARLY = 60_000;
/** A renewal that couldn't reach Supabase is tried again this much later. */
const RETRY_RENEWAL = 15_000;
/** setTimeout's longest delay. A longer one would fire at once. */
const LONGEST_TIMER = 2 ** 31 - 1;

export class AuthError extends Error {
  readonly unreachable: boolean;

  constructor(message: string, unreachable = false) {
    super(message);
    this.name = 'AuthError';
    this.unreachable = unreachable;
  }
}

let session: Session | null = read();
/** Why the last session ended, for the sign-in screen. Null after signing out. */
let endMessage: string | null = null;
let renewing: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const subscribers = new Set<() => void>();
const endListeners = new Set<() => void>();

// ---------- Local storage ----------

function isPerson(value: unknown): value is Person {
  const p = value as Person | null;
  return (
    typeof p === 'object' &&
    p !== null &&
    typeof p.id === 'string' &&
    typeof p.email === 'string' &&
    (typeof p.name === 'string' || p.name === null)
  );
}

function isSession(value: unknown): value is Session {
  const s = value as Session | null;
  return (
    typeof s === 'object' &&
    s !== null &&
    typeof s.access_token === 'string' &&
    typeof s.refresh_token === 'string' &&
    typeof s.expires_at === 'number' &&
    isPerson(s.person)
  );
}

function read(): Session | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');
    return isSession(saved) ? saved : null;
  } catch {
    return null;
  }
}

function save(next: Session | null) {
  try {
    if (next) localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage can be turned off. The session then lasts until the page closes.
  }
}

// ---------- Changing the session ----------

function notify() {
  subscribers.forEach((subscriber) => subscriber());
}

function needsRenewal(current: Session): boolean {
  return current.expires_at - RENEW_EARLY <= Date.now();
}

/* The timer renews when it fires, without asking the clock again: a frozen
   clock, as in the end-to-end tests, would never say the time had come. Only a
   delay longer than setTimeout allows is waited out in steps. */
function schedule(delay?: number) {
  clearTimeout(timer);
  if (!session) return;
  const due = Math.max(delay ?? session.expires_at - RENEW_EARLY - Date.now(), 0);
  if (due > LONGEST_TIMER) timer = setTimeout(() => schedule(due - LONGEST_TIMER), LONGEST_TIMER);
  else timer = setTimeout(() => void renew(), due);
}

function renewWhenDue() {
  if (session && needsRenewal(session)) void renew();
  else schedule();
}

/** Takes on a session. When it's someone else's, whatever the last person's data was is dropped first. */
function adopt(next: Session) {
  if (session && session.person.id !== next.person.id) endListeners.forEach((listener) => listener());
  session = next;
  endMessage = null;
  schedule();
  notify();
}

/** Ends the session. The end listeners run before the screen changes, so nothing of it shows again. */
export function endSession(message: string | null) {
  if (!session) return;
  session = null;
  endMessage = message;
  clearTimeout(timer);
  save(null);
  endListeners.forEach((listener) => listener());
  notify();
}

/** The backend refused this access token. Ends the session with the message, unless the
    session has moved on since the request went out: renewed, or someone signed in again,
    here or in another tab. That session is still good, so it stays. */
export function tokenRefused(token: string, message: string) {
  const saved = read();
  const stillCurrent = session?.access_token === token && (saved === null || saved.access_token === token);
  if (stillCurrent) endSession(message);
}

// Another tab signed in, renewed the token or signed out.
window.addEventListener('storage', (event) => {
  if (event.key !== SESSION_KEY && event.key !== null) return;
  const next = read();
  if (next) adopt(next);
  else endSession(null);
});

// ---------- Supabase Auth ----------

function headers(extra: Record<string, string> = {}): Record<string, string> {
  return { apikey: PUBLISHABLE_KEY, 'Content-Type': 'application/json', ...extra };
}

function sessionFrom(data: unknown): Session {
  const reply = data as {
    access_token?: unknown;
    refresh_token?: unknown;
    expires_in?: unknown;
    user?: { id?: unknown; email?: unknown; user_metadata?: { display_name?: unknown } };
  } | null;
  const user = reply?.user;
  const name = user?.user_metadata?.display_name;
  const next = {
    access_token: reply?.access_token,
    refresh_token: reply?.refresh_token,
    expires_at: Date.now() + Number(reply?.expires_in) * 1000,
    person: { id: user?.id, email: user?.email, name: typeof name === 'string' && name.trim() ? name : null },
  };
  if (!isSession(next) || Number.isNaN(next.expires_at)) throw new AuthError(SIGN_IN_UNREACHABLE, true);
  return next;
}

async function requestToken(grant: 'password' | 'refresh_token', body: object): Promise<Session> {
  let reply: Response;
  try {
    reply = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=${grant}`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
    });
  } catch {
    throw new AuthError(SIGN_IN_UNREACHABLE, true);
  }
  if (reply.status === 429) throw new AuthError(TOO_MANY_TRIES);
  if (reply.status >= 500) throw new AuthError(SIGN_IN_UNREACHABLE, true);
  if (!reply.ok) throw new AuthError(WRONG_PASSWORD);
  try {
    return sessionFrom(await reply.json());
  } catch {
    throw new AuthError(SIGN_IN_UNREACHABLE, true);
  }
}

/** Renews the access token once, however many requests are waiting on it. */
function renew(): Promise<void> {
  const current = session;
  if (!current) return Promise.resolve();
  renewing ??= requestToken('refresh_token', { refresh_token: current.refresh_token })
    .then((next) => {
      if (session !== current) return; // signed out, or another tab renewed it first
      save(next);
      adopt(next);
    })
    .catch((error: unknown) => {
      if (session !== current) return;
      // Offline for a moment, such as just after waking: keep the session and try again soon.
      if (error instanceof AuthError && error.unreachable) schedule(RETRY_RENEWAL);
      else endSession(SESSION_ENDED);
    })
    .finally(() => {
      renewing = null;
    });
  return renewing;
}

// On opening with a token that has expired, or is about to, it's renewed before any request.
if (session) renewWhenDue();

// ---------- What the app uses ----------

export async function signIn(email: string, password: string): Promise<void> {
  const next = await requestToken('password', { email, password });
  save(next);
  adopt(next);
}

export async function signOut(): Promise<void> {
  const current = session;
  if (!current) return;
  endSession(null);
  try {
    // scope=local ends this browser's session only, not the person's on their other devices.
    await fetch(`${SUPABASE_URL}/auth/v1/logout?scope=local`, {
      method: 'POST',
      headers: headers({ Authorization: `Bearer ${current.access_token}` }),
    });
  } catch {
    // The session is already forgotten here. Supabase lets its refresh token lapse.
  }
}

/** The access token for a request, waiting for any renewal in flight. Null when signed out.
    An expired token is never handed out: the backend would refuse it and end a session that's
    still good. When Supabase can't be reached to renew it, this throws, and the session stays
    for the renewal tried again shortly. */
export async function accessToken(): Promise<string | null> {
  if (renewing) await renewing;
  else if (session && needsRenewal(session)) await renew();
  if (session && session.expires_at <= Date.now()) throw new AuthError(SIGN_IN_UNREACHABLE, true);
  return session?.access_token ?? null;
}

/** Runs the listener whenever a session ends, before the sign-in screen shows. Returns a function that stops it. */
export function onSessionEnd(listener: () => void): () => void {
  endListeners.add(listener);
  return () => endListeners.delete(listener);
}

function subscribe(subscriber: () => void) {
  subscribers.add(subscriber);
  return () => subscribers.delete(subscriber);
}

export function useSession(): Session | null {
  return useSyncExternalStore(subscribe, () => session);
}

/** Why the last session ended, such as "Your session has ended. Sign in again.", or null. */
export function useEndMessage(): string | null {
  return useSyncExternalStore(subscribe, () => endMessage);
}
