import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['resorts/**/*.test.ts', 'scripts/**/*.test.ts', 'app/src/**/*.test.ts', 'ops/*/src/**/*.test.ts'],
    environment: 'node',
  },
});
