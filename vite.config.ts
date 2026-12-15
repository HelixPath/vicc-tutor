/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // Relative base so dist/ works from any static host or sub-path.
  base: './',
  plugins: [react(), tailwindcss()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/tests/setup.ts'],
    // Live API checks only run with `npm run test:live`.
    exclude: ['**/*.live.test.ts', '**/node_modules/**'],
    coverage: {
      provider: 'v8',
      include: ['src/engine/**/*.ts', 'src/lookup/**/*.ts'],
      thresholds: { lines: 90, statements: 90, functions: 90, branches: 90 },
    },
  },
});
