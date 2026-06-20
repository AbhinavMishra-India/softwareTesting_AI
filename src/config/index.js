import { env } from './env.js';

const appConfig = {
  environment: env.nodeEnv,
  logging: {
    level: env.logLevel,
  },
  target: {
    baseUrl: env.baseUrl,
  },
  playwright: {
    headless: env.playwrightHeadless,
    timeoutMs: env.playwrightTimeoutMs,
    retries: env.playwrightRetries,
    workers: env.playwrightWorkers,
  },
  ollama: {
    baseUrl: env.ollamaBaseUrl,
    model: env.ollamaModel,
    timeoutMs: env.ollamaTimeoutMs,
  },
  database: {
    client: 'sqlite',
    path: env.sqliteDatabasePath,
  },
  paths: {
    reportDir: env.reportDir,
    testResultsDir: env.testResultsDir,
  },
};

export default appConfig;
