import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// The backend's port. Development uses 8000; the end-to-end tests pass 8100.
const apiPort = process.env.ACCOUNTABLE_API_PORT ?? '8000';

// The two Supabase settings the browser needs, passed in by name so nothing else
// in the environment can reach the bundle. The publishable key is meant to be public.
// The unit tests get fixed values, whatever the shell holds.
const supabase = process.env.VITEST
  ? { url: 'https://supabase.test', key: 'sb_publishable_test' }
  : { url: process.env.SUPABASE_URL ?? '', key: process.env.SUPABASE_PUBLISHABLE_KEY ?? '' };

export default defineConfig({
  plugins: [react()],
  define: {
    __SUPABASE_URL__: JSON.stringify(supabase.url),
    __SUPABASE_PUBLISHABLE_KEY__: JSON.stringify(supabase.key),
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: `http://127.0.0.1:${apiPort}` },
    },
    // Prepare the app's modules when the server starts, so the first page is quick.
    warmup: {
      clientFiles: [
        './src/main.tsx',
        './src/App.tsx',
        './src/pages/*.tsx',
        './src/components/*.tsx',
        './src/dashboard/*.tsx',
        './src/pipeline/*.tsx',
      ],
    },
  },
  // Every library, listed up front, so Vite never finds a new one on first use
  // and reloads the page mid-session or mid-test.
  optimizeDeps: {
    include: [
      'react',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'react-dom',
      'react-dom/client',
      'react-router',
      '@tanstack/react-query',
      '@tanstack/react-table',
      '@tanstack/react-virtual',
      '@dnd-kit/core',
      '@dnd-kit/sortable',
      '@dnd-kit/utilities',
      'recharts',
      'radix-ui',
      'cmdk',
      'react-hook-form',
      'zod',
      '@hookform/resolvers/zod',
      'date-fns',
      'lucide-react',
      'sonner',
    ],
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // A leftover it.only would skip every other test, so it fails the run instead.
    allowOnly: false,
    // Outside CI a unit test that takes more than a second fails, so the suite
    // stays quick on CI's much slower machine, which doesn't apply the limit.
    testTimeout: process.env.CI ? 5000 : 1000,
    css: { modules: { classNameStrategy: 'non-scoped' } },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**'],
      reporter: [['text', { skipFull: true }]],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
});
