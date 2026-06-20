import { UIFailureAnalysisAgent } from '../src/agents/uiFailureAnalysisAgent.js';

const parseArgs = (args) => {
  const options = {
    errorText: undefined,
    errorFile: undefined,
    screenshotPath: undefined,
    outputPath: undefined,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === '--error') {
      options.errorText = args[index + 1];
      index += 1;
      continue;
    }

    if (arg === '--error-file') {
      options.errorFile = args[index + 1];
      index += 1;
      continue;
    }

    if (arg === '--screenshot') {
      options.screenshotPath = args[index + 1];
      index += 1;
      continue;
    }

    if (arg === '--output') {
      options.outputPath = args[index + 1];
      index += 1;
    }
  }

  return options;
};

const run = async () => {
  const options = parseArgs(process.argv.slice(2));
  const agent = new UIFailureAnalysisAgent({
    outputPath: options.outputPath,
  });
  const analysis = await agent.analyze(options);

  console.log(JSON.stringify(analysis, null, 2));
};

run().catch((error) => {
  console.error(`Failure analysis failed: ${error.message}`);
  process.exitCode = 1;
});
