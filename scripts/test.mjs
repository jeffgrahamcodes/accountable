// npm test: the backend, frontend and end-to-end suites in turn, even after a
// failure. Prints which passed and exits 1 if any failed.

import { runSteps, TEST_SUITES } from './steps.mjs';

runSteps(TEST_SUITES);
