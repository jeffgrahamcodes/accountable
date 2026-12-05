// npm run dev: the app on the team's data in Supabase, signing in with Supabase,
// with the three settings from .env (scripts/env.mjs).
// npm run dev:local (--local): the same app on the local file data/accountable.db,
// with the stand-in sign-in (decision 11) on port 8001. It reads no .env and
// removes the Supabase settings, so it can never reach Supabase.
// Either way: check the settings and ports, install what's missing on the first
// run, then start the servers together and open the app. Uses only Node's built-in
// modules until the installs are done, so it works on a fresh clone.

import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { connect } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSettings, SUPABASE_SETTINGS } from './env.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const local = process.argv.includes('--local');
const commandName = local ? 'npm run dev:local' : 'npm run dev';
const API_PORT = 8000;
const WEB_PORT = 5173;
const STAND_IN_PORT = 8001;
const STAND_IN_URL = `http://127.0.0.1:${STAND_IN_PORT}`;
const STAND_IN_KEY = 'sb_publishable_stand_in';

function fail(message) {
  console.error(`\n${message}\nSee docs/STATUS.md, "How to run".\n`);
  process.exit(1);
}

// Each command is one string: Node warns about arguments passed beside shell: true.
function hasCommand(command) {
  const probe = spawnSync(`${command} --version`, { cwd: root, shell: true, stdio: 'ignore' });
  return probe.status === 0;
}

function olderThan(target, source) {
  if (!existsSync(target)) return true;
  if (!existsSync(source)) return false;
  return statSync(target).mtimeMs < statSync(source).mtimeMs;
}

function run(command, what) {
  console.log(`\n${what}...\n`);
  const result = spawnSync(command, { cwd: root, shell: true, stdio: 'inherit' });
  if (result.status !== 0) fail(`${what} failed.`);
}

function inWords(items) {
  return items.length === 1 ? String(items[0]) : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/* The Supabase settings each server gets: the backend needs the database and where
   to check tokens, the frontend where to sign in and the publishable key. */
function serverSettings() {
  if (local) {
    return {
      api: { SUPABASE_URL: STAND_IN_URL },
      web: { SUPABASE_URL: STAND_IN_URL, SUPABASE_PUBLISHABLE_KEY: STAND_IN_KEY },
    };
  }
  const { values, missing } = loadSettings();
  if (missing.length) {
    fail(
      `${inWords(missing)} ${missing.length === 1 ? 'is' : 'are'} missing from .env. ` +
        `Add ${missing.length === 1 ? 'it' : 'them'} from Supabase's dashboard, ` +
        'or run npm run dev:local to use the local file and the stand-in sign-in instead.',
    );
  }
  const { DATABASE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = values;
  return { api: { DATABASE_URL, SUPABASE_URL }, web: { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } };
}

/* Whether anything answers on the port, on either of this computer's addresses. */
function answers(port, host) {
  return new Promise((resolve) => {
    const socket = connect({ port, host });
    socket.setTimeout(1000);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => resolve(false));
  });
}

async function checkPorts(ports) {
  const taken = [];
  for (const port of ports) {
    if ((await answers(port, '127.0.0.1')) || (await answers(port, '::1'))) taken.push(port);
  }
  if (taken.length) {
    const noun = taken.length === 1 ? `Port ${taken[0]} is` : `Ports ${inWords(taken)} are`;
    fail(
      `${noun} taken. Close whatever is using ${taken.length === 1 ? 'it' : 'them'}, then run ${commandName} again.`,
    );
  }
}

const [major] = process.versions.node.split('.').map(Number);
if (major < 24) fail(`Accountable needs Node.js 24 or later. This is Node.js ${process.versions.node}.`);
if (!hasCommand('uv')) fail('Accountable needs uv, the Python package manager, and it was not found.');

const settings = serverSettings();
// Each server gets only its own settings, and none comes from the shell.
for (const name of SUPABASE_SETTINGS) delete process.env[name];
await checkPorts(local ? [API_PORT, WEB_PORT, STAND_IN_PORT] : [API_PORT, WEB_PORT]);

if (olderThan(join(root, 'node_modules'), join(root, 'package-lock.json'))) {
  run('npm install', 'Installing the frontend packages (first run only)');
}
if (olderThan(join(root, '.venv'), join(root, 'uv.lock'))) {
  run('uv sync', 'Installing the backend packages (first run only)');
}

const { default: concurrently } = await import('concurrently');

const standIn = {
  name: 'auth',
  prefixColor: 'magenta',
  command: `node scripts/stand-in-auth.mjs --port ${STAND_IN_PORT}`,
};
const servers = [
  {
    name: 'api',
    prefixColor: 'green',
    command: `uv run uvicorn accountable.main:app --host 127.0.0.1 --port ${API_PORT}`,
    env: settings.api,
  },
  {
    name: 'web',
    prefixColor: 'cyan',
    command: 'node scripts/wait-for-api.mjs && npm run dev -w frontend -- --open',
    env: settings.web,
  },
];

const { result } = concurrently(local ? [standIn, ...servers] : servers, {
  cwd: root,
  killOthersOn: ['failure', 'success'],
});

result.then(
  () => process.exit(0),
  () => process.exit(1),
);
