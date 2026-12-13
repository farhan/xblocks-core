import { defineConfig, devices } from '@playwright/test';

import { settings } from './config';

// Read lazily by Playwright's workers too; fails early with a clear message if .env is missing.
const timeout = settings().timeoutMs;

export default defineConfig({
  testDir: './tests',
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  // A whole author + learner flow against dev servers; individual steps use `timeout` below.
  timeout: 4 * timeout,
  expect: { timeout },
  use: {
    trace: 'retain-on-failure',
    actionTimeout: timeout,
    navigationTimeout: timeout,
  },
  projects: [
    // Logs in each role once and prepares the course; the tests reuse the saved storage state.
    { name: 'setup', testMatch: /.*\.setup\.ts/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1400, height: 1000 } },
      dependencies: ['setup'],
    },
  ],
});
