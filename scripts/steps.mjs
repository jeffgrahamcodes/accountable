// Runs commands in turn from the repo root, carrying on after a failure, then
// prints which passed and exits 1 if any failed. The Supabase settings are taken
// out of the environment every command gets, in case they're set in the shell,
// so no check or test can reach Supabase.

import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withoutSupabase } from './env.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export const TEST_SUITES = [
  { name: 'Backend unit tests (pytest, 80% coverage)', command: 'npm run test:backend' },
  { name: 'Frontend unit tests (Vitest, 80% coverage)', command: 'npm run test:frontend' },
  { name: 'End-to-end tests (Playwright)', command: 'npm run test:e2e', endToEnd: true },
];

export function runSteps(steps) {
  const results = steps.map(({ name, command, env }) => {
    console.log(`\n=== ${name} ===\n`);
    const run = spawnSync(command, { cwd: root, shell: true, stdio: 'inherit', env: { ...withoutSupabase(), ...env } });
    return { name, passed: run.status === 0 };
  });

  console.log('\n=== Summary ===');
  for (const { name, passed } of results) console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}`);
  const failed = results.filter((r) => !r.passed).length;
  console.log(failed ? `\n${failed} of ${results.length} failed.` : `\nAll ${results.length} passed.`);
  process.exit(failed ? 1 : 0);
}
