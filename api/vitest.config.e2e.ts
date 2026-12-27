import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.e2e-spec.ts'],
    globalSetup: ['test/global-setup.ts'],
    // Some tests hash many passwords, which can take more than the default 5 seconds.
    testTimeout: 20_000,
  },
});
