// npm run dev: install what's missing on the first run, then start the backend
// and the frontend together and open the dashboard. Uses only Node's built-in
// modules until the installs are done, so it works on a fresh clone.

import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const API_PORT = '8000';

function fail(message) {
  console.error(`\n${message}\nSee docs/STATUS.md, "How to run".\n`);
  process.exit(1);
}

function hasCommand(command) {
  const probe = spawnSync(command, ['--version'], { cwd: root, shell: true, stdio: 'ignore' });
  return probe.status === 0;
}

function olderThan(target, source) {
  if (!existsSync(target)) return true;
  if (!existsSync(source)) return false;
  return statSync(target).mtimeMs < statSync(source).mtimeMs;
}

function run(command, args, what) {
  console.log(`\n${what}...\n`);
  const result = spawnSync(command, args, { cwd: root, shell: true, stdio: 'inherit' });
  if (result.status !== 0) fail(`${what} failed.`);
}

const [major] = process.versions.node.split('.').map(Number);
if (major < 24) fail(`Accountable needs Node.js 24 or later. This is Node.js ${process.versions.node}.`);
if (!hasCommand('uv')) fail('Accountable needs uv, the Python package manager, and it was not found.');

if (olderThan(join(root, 'node_modules'), join(root, 'package-lock.json'))) {
  run('npm', ['install'], 'Installing the frontend packages (first run only)');
}
if (olderThan(join(root, '.venv'), join(root, 'uv.lock'))) {
  run('uv', ['sync'], 'Installing the backend packages (first run only)');
}

const { default: concurrently } = await import('concurrently');

const { result } = concurrently(
  [
    {
      name: 'api',
      prefixColor: 'green',
      command: `uv run uvicorn accountable.main:app --host 127.0.0.1 --port ${API_PORT}`,
    },
    {
      name: 'web',
      prefixColor: 'cyan',
      command: 'node scripts/wait-for-api.mjs && npm run dev -w frontend -- --open',
    },
  ],
  {
    cwd: root,
    killOthersOn: ['failure', 'success'],
  },
);

result.then(
  () => process.exit(0),
  () => process.exit(1),
);
