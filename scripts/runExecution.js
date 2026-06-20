import { ExecutionAgent } from '../src/agents/executionAgent.js';

const parseArgs = (args) => {
  const options = {
    configPath: undefined,
    testPath: undefined,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === '--config') {
      options.configPath = args[index + 1];
      index += 1;
      continue;
    }

    if (arg === '--test-path') {
      options.testPath = args[index + 1];
      index += 1;
    }
  }

  return options;
};

const run = async () => {
  const options = parseArgs(process.argv.slice(2));
  const agent = new ExecutionAgent(options);
  const result = await agent.execute(options);

  console.log(`Execution completed with exit code ${result.exitCode}.`);
  console.log(`HTML report: ${result.htmlReportDir}`);
  console.log(`Artifacts, screenshots, traces: ${result.artifactDir}`);
  console.log(`JSON results: ${result.jsonResultsPath}`);

  process.exitCode = result.exitCode;
};

run().catch((error) => {
  console.error(`Execution failed: ${error.message}`);
  process.exitCode = 1;
});
