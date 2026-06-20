import dotenv from 'dotenv';

dotenv.config({ quiet: true });

const toBoolean = (value, defaultValue = false) => {
  if (value === undefined) {
    return defaultValue;
  }

  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
};

const toInteger = (value, defaultValue) => {
  if (value === undefined || value === '') {
    return defaultValue;
  }

  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) {
    throw new Error(`Expected integer-compatible value, received: ${value}`);
  }

  return parsed;
};

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  logLevel: process.env.LOG_LEVEL ?? 'info',
  baseUrl: process.env.BASE_URL ?? 'http://localhost:3000',
  playwrightHeadless: toBoolean(process.env.PLAYWRIGHT_HEADLESS, true),
  playwrightTimeoutMs: toInteger(process.env.PLAYWRIGHT_TIMEOUT_MS, 30000),
  playwrightRetries: toInteger(process.env.PLAYWRIGHT_RETRIES, 0),
  playwrightWorkers: toInteger(process.env.PLAYWRIGHT_WORKERS, 1),
  ollamaBaseUrl: process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434',
  ollamaModel: process.env.OLLAMA_MODEL ?? 'llama3.1',
  ollamaTimeoutMs: toInteger(process.env.OLLAMA_TIMEOUT_MS, 60000),
  sqliteDatabasePath: process.env.SQLITE_DATABASE_PATH ?? './data/testing-framework.sqlite',
  reportDir: process.env.REPORT_DIR ?? './reports',
  testResultsDir: process.env.TEST_RESULTS_DIR ?? './test-results',
};
