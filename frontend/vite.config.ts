import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// The backend's port. Development uses 8000; the end-to-end tests pass 8100.
const apiPort = process.env.ACCOUNTABLE_API_PORT ?? '8000';

export default defineConfig({
  plugins: [react()],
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
