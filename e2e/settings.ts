/* Shared by the Playwright config and the fixtures. The end-to-end tests use
   their own ports and database, so they never touch data/accountable.db and
   work while npm run dev is running. */

import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '..');
export const API_PORT = 8100;
export const WEB_PORT = 5180;
export const DB = 'tmp/e2e.db';
// Thursday, December 3, 2026, 3:00 PM local time, in the backend and the browser.
export const TODAY = '2026-12-03T15:00:00';
