import { defineConfig, devices } from '@playwright/test'

// The suite runs against the Development stack, serially: every test imports into its own object,
// but the Api's limits and the single signed-in browser make one worker the simple, steady choice.
// The settings are read when a fixture needs them, never here, so `playwright test --list` works
// without 1Password; a missing one fails inside the fixture with its name.
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: 'list',
  outputDir: 'test-results',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: process.env.APP_URL,
    locale: 'en-US',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
