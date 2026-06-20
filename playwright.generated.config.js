import { defineConfig, devices } from '@playwright/test';
import appConfig from './src/config/index.js';

export default defineConfig({
  testDir: './generated-tests/specs',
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
    ['html', { outputFolder: 'reports/generated-playwright-html', open: 'never' }],
    ['json', { outputFile: 'reports/generated-playwright-results/results.json' }],
  ],
  outputDir: 'reports/generated-playwright-artifacts',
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
