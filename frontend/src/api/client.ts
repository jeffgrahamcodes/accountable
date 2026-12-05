/* The fetch wrapper. Every request carries the session's access token, and
   nothing is sent while signed out. A 401 ends the session with its message,
   unless the session has moved on since the request went out. Errors carry the
   backend's message and fields. A network failure, or a reply without the JSON
   error shape, means the server can't be reached, which shows the ServerDown
   message. */

import { useSyncExternalStore } from 'react';
import { accessToken, tokenRefused } from '../lib/auth';

export const SIGN_IN_TO_CONTINUE = 'Sign in to continue.';

export class ApiError extends Error {
  readonly status: number;
  readonly fields: Record<string, string>;

  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
  }
}

export class ServerUnreachableError extends Error {
  constructor() {
    super("Can't reach the Accountable server. Check your internet connection, then refresh.");
    this.name = 'ServerUnreachableError';
  }
}

function isErrorBody(data: unknown): data is { message: string; fields?: Record<string, string> } {
  return typeof data === 'object' && data !== null && typeof (data as { message?: unknown }).message === 'string';
}

function headers(token: string, body: unknown): Record<string, string> {
  const sent: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (body !== undefined) sent['Content-Type'] = 'application/json';
  return sent;
}

async function readJson(reply: Response): Promise<unknown> {
  try {
    return await reply.json();
  } catch {
    return undefined;
  }
}

export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = await accessToken();
  if (!token) throw new ApiError(401, SIGN_IN_TO_CONTINUE);
  let reply: Response;
  try {
    reply = await fetch(`/api${path}`, {
      method,
      headers: headers(token, body),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ServerUnreachableError();
  }
  if (reply.status === 204) return undefined as T;
  const data = await readJson(reply);
  if (reply.status === 401) {
    const message = isErrorBody(data) ? data.message : SIGN_IN_TO_CONTINUE;
    tokenRefused(token, message);
    throw new ApiError(401, message);
  }
  if (reply.ok && data !== undefined) return data as T;
  if (isErrorBody(data)) throw new ApiError(reply.status, data.message, data.fields ?? {});
  throw new ServerUnreachableError();
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  delete: <T = void>(path: string) => request<T>('DELETE', path),
};

/* Whether the server has been found unreachable. Once set, the shell shows
   the ServerDown message until the page is refreshed. */
let serverDown = false;
const listeners = new Set<() => void>();

export function markServerDown() {
  if (serverDown) return;
  serverDown = true;
  listeners.forEach((l) => l());
}

export function useServerDown(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => serverDown,
  );
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Try again.';
}
