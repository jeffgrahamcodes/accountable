// The Supabase settings, from the environment or from the git-ignored .env at the
// repo root, read with Node's own util.parseEnv so no dotenv package is needed.
// Only the commands that use Supabase (npm run dev, and later build and start) read
// it. The backend never does, and the tests and npm run dev:local never call this.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export const ENV_FILE = join(root, '.env');

// The settings that reach Supabase. The test scripts and dev:local remove them.
export const SUPABASE_SETTINGS = ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'];

/* Each named setting, with a value already in the environment winning over the
   file's. An empty value counts as not set. Returns the values found and the
   names of the missing ones. */
export function loadSettings(names = SUPABASE_SETTINGS, file = ENV_FILE) {
  const fromFile = existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {};
  const values = {};
  const missing = [];
  for (const name of names) {
    const value = process.env[name] || fromFile[name];
    if (value) values[name] = value;
    else missing.push(name);
  }
  return { values, missing };
}

/* The environment without the Supabase settings, for anything that must never reach Supabase. */
export function withoutSupabase(env = process.env) {
  const copy = { ...env };
  for (const name of SUPABASE_SETTINGS) delete copy[name];
  return copy;
}
