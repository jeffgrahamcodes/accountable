/* Shared by the Playwright config, the fixtures and the helpers. The end-to-end
   tests use their own ports, database and stand-in sign-in (decision 11), so they
   never touch data/accountable.db or Supabase, and work while either dev command
   is running. */

import path from 'node:path';
import * as standIn from '../scripts/stand-in-auth.mjs';

export const ROOT = path.resolve(import.meta.dirname, '..');
export const API_PORT = 8100;
export const WEB_PORT = 5180;
export const AUTH_PORT = 8101;
export const WEB_ORIGIN = `http://localhost:${WEB_PORT}`;
export const DB = 'tmp/e2e.db';
// Thursday, December 3, 2026, 3:00 PM local time, in the backend and the browser.
export const TODAY = '2026-12-03T15:00:00';

// The stand-in sign-in, which SUPABASE_URL points at for the backend and Vite.
export const SUPABASE_URL = `http://127.0.0.1:${AUTH_PORT}`;
export const PUBLISHABLE_KEY = 'sb_publishable_stand_in';
// Where the frontend keeps the session in local storage.
export const SESSION_KEY = 'accountable.session';

export interface Person {
  id: string;
  email: string;
  name: string | null;
}

export const PEOPLE: Record<'priya' | 'tom' | 'jo', Person> = standIn.PEOPLE;
// Can sign in to the stand-in, but hasn't been given access (decision 13).
export const OUTSIDER: Person = standIn.OUTSIDER;
export const PASSWORD: string = standIn.PASSWORD;
