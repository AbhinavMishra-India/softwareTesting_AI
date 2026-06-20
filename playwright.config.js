import { defineConfig, devices } from '@playwright/test';
import appConfig from './src/config/index.js';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: appConfig.playwright.timeoutMs,
  expect: {
    timeout: 5000,
  },
  fullyParallel: true,
  forbidOnly: process.env.CI === 'true',
  retries: appConfig.playwright.retries,
  workers: appConfig.playwright.workers,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['json', { outputFile: 'test-results/results.json' }],
  ],
  outputDir: appConfig.paths.testResultsDir,
  use: {
    baseURL: appConfig.target.baseUrl,
    headless: appConfig.playwright.headless,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
