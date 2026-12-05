// npm run build: builds the frontend into frontend/dist/ (deploy.md), with the two
// settings the browser needs, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, from the
// environment or from .env (scripts/env.mjs). Render runs it with the settings
// entered in its dashboard.

import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadSettings, withoutSupabase } from './env.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BROWSER_SETTINGS = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'];

export function fail(message) {
  console.error(`\n${message}\nSee docs/STATUS.md, "How to run".\n`);
  process.exit(1);
}

export function missingMessage(missing) {
  const names = missing.length === 1 ? missing[0] : `${missing.slice(0, -1).join(', ')} and ${missing.at(-1)}`;
  const them = missing.length === 1 ? 'it' : 'them';
  return `${names} ${missing.length === 1 ? 'is' : 'are'} missing. Add ${them} to .env from Supabase's dashboard.`;
}

export function build() {
  const { values, missing } = loadSettings(BROWSER_SETTINGS);
  if (missing.length) fail(missingMessage(missing));
  console.log('\nBuilding the frontend into frontend/dist/...\n');
  const result = spawnSync('npm run build -w frontend', {
    cwd: root,
    shell: true,
    stdio: 'inherit',
    env: { ...withoutSupabase(), ...values },
  });
  if (result.status !== 0) fail('Building the frontend failed.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) build();
