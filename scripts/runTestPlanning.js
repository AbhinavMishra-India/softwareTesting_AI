import { TestPlanningAgent } from '../src/agents/testPlanningAgent.js';
import appConfig from '../src/config/index.js';

const parseArgs = (args) => {
  const options = {
    runId: undefined,
    databasePath: undefined,
    outputPath: undefined,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === '--run-id') {
      options.runId = Number.parseInt(args[index + 1], 10);
      index += 1;
      continue;
    }

    if (arg === '--database') {
      options.databasePath = args[index + 1];
      index += 1;
      continue;
    }

    if (arg === '--output') {
      options.outputPath = args[index + 1];
      index += 1;
    }
  }

  if (options.runId !== undefined && Number.isNaN(options.runId)) {
    throw new Error('--run-id must be an integer.');
  }

  return options;
};

const run = async () => {
  const options = parseArgs(process.argv.slice(2));
  const agent = new TestPlanningAgent({
    databasePath: options.databasePath,
    outputPath: options.outputPath,
  });

  try {
    const plan = await agent.createPlan({
      runId: options.runId,
      outputPath: options.outputPath,
    });

    console.log(`Test planning completed for discovery run ${plan.metadata.discoveryRunId}.`);
    console.log(`Scenarios generated: ${plan.scenarios.length}`);
    console.log(`Source database: ${options.databasePath ?? appConfig.database.path}`);
    console.log(`Output JSON: ${options.outputPath ?? './reports/test-plans/latest-test-plan.json'}`);
  } finally {
    await agent.database.close();
  }
};

run().catch((error) => {
  console.error(`Test planning failed: ${error.message}`);
  process.exitCode = 1;
});
