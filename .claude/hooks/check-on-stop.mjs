// Claude Code Stop hook: runs npm run check:quick when Claude finishes a turn.
// If it fails, the hook blocks the stop and sends the failing checks' output
// back to Claude to fix. It blocks only once: Claude Code marks the next stop
// with stop_hook_active, and then the hook lets Claude stop, telling the user
// if the check still fails.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const LINES_PER_CHECK = 150;

function readEvent() {
  try {
    return JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    return {};
  }
}

function runQuickCheck() {
  const run = spawnSync('npm run check:quick 2>&1', {
    cwd: root,
    shell: true,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
  });
  return { passed: run.status === 0, output: run.stdout ?? '' };
}

// check.mjs prints "=== name ===" before each check's output, and "FAIL  name" in its summary.
function failedChecks(output) {
  const parts = output.split(/^=== (.+) ===$/m);
  const outputs = new Map();
  for (let i = 1; i < parts.length; i += 2) outputs.set(parts[i], parts[i + 1].trim());
  return [...output.matchAll(/^FAIL {2}(.+)$/gm)].map(([, name]) => ({ name, output: outputs.get(name) ?? '' }));
}

// The end of a long output, where test runners put their failures.
function lastLines(text) {
  const lines = text.split('\n');
  if (lines.length <= LINES_PER_CHECK) return text;
  return [`(${lines.length - LINES_PER_CHECK} earlier lines cut)`, ...lines.slice(-LINES_PER_CHECK)].join('\n');
}

function feedback(failures, output) {
  const names = failures.map((check) => check.name).join(', ');
  const details = failures.length
    ? failures.map((check) => `=== ${check.name} ===\n${lastLines(check.output)}`).join('\n\n')
    : lastLines(output);
  return [
    `npm run check:quick failed: ${names || 'it could not run'}.`,
    'Fix what it found without weakening a rule, then finish your turn.',
    'This hook blocks only once, so if something still fails, say so in your reply.',
    '',
    details,
  ].join('\n');
}

const { stop_hook_active: alreadyBlocked } = readEvent();
const { passed, output } = runQuickCheck();

if (!passed) {
  const failures = failedChecks(output);
  if (alreadyBlocked) {
    const names = failures.map((check) => check.name).join(', ');
    console.log(JSON.stringify({ systemMessage: `npm run check:quick still fails: ${names || 'it could not run'}.` }));
  } else {
    console.log(JSON.stringify({ decision: 'block', reason: feedback(failures, output) }));
  }
}
