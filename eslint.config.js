import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores([
    '.venv/',
    'course/',
    'community_contributions/',
    'docs/',
    '**/dist/',
    '**/coverage/',
    'test-results/',
    'tmp/',
  ]),
  {
    files: ['**/*.{js,mjs,ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    rules: { complexity: ['error', 15] },
  },
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended, jsxA11y.flatConfigs.recommended],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['*.js', 'scripts/**', '.claude/hooks/**', 'e2e/**', 'frontend/vite.config.ts'],
    languageOptions: { globals: globals.node },
  },
  // Last, so Prettier alone decides formatting.
  prettier,
]);
