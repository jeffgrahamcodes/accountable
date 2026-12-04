// npm test: the backend, frontend and end-to-end suites in turn, even after a
// failure. Prints which passed and exits 1 if any failed.

import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const suites = [
  ['Backend (pytest)', 'npm run test:backend'],
  ['Frontend (Vitest)', 'npm run test:frontend'],
  ['End-to-end (Playwright)', 'npm run test:e2e'],
];

const results = suites.map(([name, command]) => {
  console.log(`\n=== ${name} ===\n`);
  const run = spawnSync(command, { cwd: root, shell: true, stdio: 'inherit' });
  return { name, passed: run.status === 0 };
});

console.log('\n=== Summary ===');
for (const { name, passed } of results) console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}`);
const failed = results.filter((r) => !r.passed).length;
console.log(failed ? `\n${failed} of ${results.length} suites failed.` : `\nAll ${results.length} suites passed.`);
process.exit(failed ? 1 : 0);
