// Live checks against the real lookup APIs: `npm run test:live`.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { globals: true, include: ['src/tests/live/**/*.live.test.ts'], environment: 'node', testTimeout: 240_000 },
});
