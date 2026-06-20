import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ApplicationDiscoveryAgent } from './src/agents/applicationDiscoveryAgent.js';
import { TestPlanningAgent } from './src/agents/testPlanningAgent.js';
import { TestGeneratorAgent } from './src/agents/testGeneratorAgent.js';
import { ExecutionAgent } from './src/agents/executionAgent.js';
import { UIFailureAnalysisAgent } from './src/agents/uiFailureAnalysisAgent.js';
import appConfig from './src/config/index.js';

const DEFAULT_PLAN_PATH = './reports/test-plans/latest-test-plan.json';
const DEFAULT_FAILURE_RESULTS_PATH = './reports/generated-playwright-results/results.json';

const command = process.argv[2];
const commandArgs = process.argv.slice(3);

const readOption = (name) => {
  const index = commandArgs.indexOf(name);
  return index >= 0 ? commandArgs[index + 1] : undefined;
};

const positional = () => commandArgs.filter((arg) => !arg.startsWith('--'));

const printHelp = () => {
  console.log(`Usage:
  node app.js discover <url>
  node app.js plan
  node app.js generate
  node app.js execute
  node app.js analyze

Options:
  discover --max-pages <number> --database <path>
  plan --run-id <id> --database <path> --output <path>
  generate --plan <path> --output-dir <dir>
  execute --test-path <path>
  analyze --error <text> --error-file <path> --screenshot <path> --output <path>`);
};

const runDiscover = async () => {
  const url = readOption('--url') ?? positional()[0] ?? appConfig.target.baseUrl;
  const maxPages = readOption('--max-pages');
  const agent = new ApplicationDiscoveryAgent({
    databasePath: readOption('--database'),
    maxPages: maxPages ? Number.parseInt(maxPages, 10) : undefined,
  });

  try {
    const result = await agent.crawl(url);
    console.log(`Discovery completed for ${result.startUrl}`);
    console.log(`Run ID: ${result.runId}`);
    console.log(`Pages captured: ${result.pageCount}`);
  } finally {
    await agent.database.close();
  }
};

const runPlan = async () => {
  const runId = readOption('--run-id');
  const outputPath = readOption('--output') ?? DEFAULT_PLAN_PATH;
  const agent = new TestPlanningAgent({
    databasePath: readOption('--database'),
    outputPath,
  });

  try {
    const plan = await agent.createPlan({
      runId: runId ? Number.parseInt(runId, 10) : undefined,
      outputPath,
    });
    console.log(`Test plan created for discovery run ${plan.metadata.discoveryRunId}`);
    console.log(`Scenarios generated: ${plan.scenarios.length}`);
    console.log(`Output JSON: ${outputPath}`);
  } finally {
    await agent.database.close();
  }
};

const runGenerate = async () => {
  const agent = new TestGeneratorAgent({
    planPath: readOption('--plan') ?? DEFAULT_PLAN_PATH,
    outputDir: readOption('--output-dir'),
  });
  const result = await agent.generate();

  console.log(`Generated ${result.writtenFiles.length} file(s) from ${result.scenarioCount} scenario(s).`);
  console.log(`Output directory: ${result.outputDir}`);
};

const runExecute = async () => {
  const agent = new ExecutionAgent({
    testPath: readOption('--test-path'),
    configPath: readOption('--config'),
  });
  const result = await agent.execute();

  console.log(`Execution completed with exit code ${result.exitCode}.`);
  console.log(`HTML report: ${result.htmlReportDir}`);
  console.log(`Artifacts, screenshots, traces: ${result.artifactDir}`);
  console.log(`JSON results: ${result.jsonResultsPath}`);
  process.exitCode = result.exitCode;
};

const runAnalyze = async () => {
  const fallbackFailure = await readLatestPlaywrightFailure();
  const agent = new UIFailureAnalysisAgent({
    outputPath: readOption('--output'),
  });
  const analysis = await agent.analyze({
    errorText: readOption('--error') ?? fallbackFailure.errorText,
    errorFile: readOption('--error-file'),
    screenshotPath: readOption('--screenshot') ?? fallbackFailure.screenshotPath,
    outputPath: readOption('--output'),
  });

  console.log(JSON.stringify(analysis, null, 2));
};

const readLatestPlaywrightFailure = async () => {
  try {
    const results = JSON.parse(await readFile(resolve(DEFAULT_FAILURE_RESULTS_PATH), 'utf8'));
    return findFailure(results);
  } catch {
    return {
      errorText: '',
      screenshotPath: undefined,
    };
  }
};

const findFailure = (value) => {
  if (!value || typeof value !== 'object') {
    return { errorText: '', screenshotPath: undefined };
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const result = findFailure(item);
      if (result.errorText || result.screenshotPath) {
        return result;
      }
    }

    return { errorText: '', screenshotPath: undefined };
  }

  const errorText = value.error?.message ?? value.error?.stack ?? value.message ?? '';
  const screenshot = Array.isArray(value.attachments)
    ? value.attachments.find((attachment) => attachment.contentType === 'image/png' || attachment.name === 'screenshot')
    : null;

  if (errorText || screenshot?.path) {
    return {
      errorText,
      screenshotPath: screenshot?.path,
    };
  }

  for (const item of Object.values(value)) {
    const result = findFailure(item);
    if (result.errorText || result.screenshotPath) {
      return result;
    }
  }

  return { errorText: '', screenshotPath: undefined };
};

const handlers = {
  discover: runDiscover,
  plan: runPlan,
  generate: runGenerate,
  execute: runExecute,
  analyze: runAnalyze,
  help: printHelp,
};

if (!command || !handlers[command]) {
  printHelp();
  process.exitCode = command ? 1 : 0;
} else {
  Promise.resolve(handlers[command]()).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
