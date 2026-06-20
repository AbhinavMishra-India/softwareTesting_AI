import { TestGeneratorAgent } from '../src/agents/testGeneratorAgent.js';

const parseArgs = (args) => {
  const options = {
    planPath: undefined,
    outputDir: undefined,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === '--plan') {
      options.planPath = args[index + 1];
      index += 1;
      continue;
    }

    if (arg === '--output-dir') {
      options.outputDir = args[index + 1];
      index += 1;
    }
  }

  return options;
};

const run = async () => {
  const options = parseArgs(process.argv.slice(2));
  const agent = new TestGeneratorAgent(options);
  const result = await agent.generate(options);

  console.log(`Generated ${result.writtenFiles.length} file(s) from ${result.scenarioCount} scenario(s).`);
  console.log(`Output directory: ${result.outputDir}`);
};

run().catch((error) => {
  console.error(`Test generation failed: ${error.message}`);
  process.exitCode = 1;
});
