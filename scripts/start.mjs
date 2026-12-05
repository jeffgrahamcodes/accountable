// npm start: builds the frontend, then runs the built app on this computer the way
// Render does (deploy.md): one server at http://localhost:8000 serving the frontend
// and the API, on the team's data and signing in with Supabase, with the settings
// from .env. It opens no browser and has no stand-in.

import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, fail, missingMessage } from './build.mjs';
import { loadSettings, withoutSupabase } from './env.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8000;

const { values, missing } = loadSettings();
if (missing.length) fail(missingMessage(missing));
build();

console.log(`\nStarting Accountable at http://localhost:${PORT}. Press Ctrl+C to stop.\n`);
const { DATABASE_URL, SUPABASE_URL } = values;
const result = spawnSync(`uv run uvicorn accountable.main:built_app --factory --host 127.0.0.1 --port ${PORT}`, {
  cwd: root,
  shell: true,
  stdio: 'inherit',
  // The backend needs the database and where to check tokens. It never reads .env itself.
  env: { ...withoutSupabase(), DATABASE_URL, SUPABASE_URL },
});
process.exit(result.status ?? 1);
