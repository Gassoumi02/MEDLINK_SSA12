import { defineConfig, devices } from '@playwright/test';

/**
 * MediLink end-to-end tests. They drive the real app in the nginx container (http://localhost:3000),
 * which talks to the real gateway (8080) and Keycloak (8180). Nothing is mocked.
 *
 *   npm run e2e                      (from frontend/)  every spec except resilience
 *   npx playwright test demo-flow    (from frontend/e2e/) one spec
 *   bash e2e/run-resilience.sh       stops/starts matching-service, see that script
 */
export default defineConfig({
  testDir: '.',
  outputDir: './test-results',
  // The specs share one live stack and its data (stock counts, slots), so they run one at a time.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [
    ['list'],
    ['html', { outputFolder: './playwright-report', open: 'never' }],
    ['json', { outputFile: './reports/results.json' }],
  ],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    locale: 'en-GB',
    timezoneId: 'Africa/Tunis',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'chromium',
      testMatch: /.*\.spec\.ts/,
      testIgnore: /resilience\.spec\.ts/,
      dependencies: ['setup'],
    },
    {
      // Stops a container: only run through run-resilience.sh (or explicitly with --project=resilience).
      name: 'resilience',
      testMatch: /resilience\.spec\.ts/,
      dependencies: ['setup'],
      timeout: 240_000,
    },
  ],
});
