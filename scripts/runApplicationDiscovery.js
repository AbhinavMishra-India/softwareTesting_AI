import { ApplicationDiscoveryAgent } from '../src/agents/applicationDiscoveryAgent.js';
import appConfig from '../src/config/index.js';

const parseArgs = (args) => {
  const options = {
    url: null,
    maxPages: undefined,
    databasePath: undefined,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === '--url') {
      options.url = args[index + 1];
      index += 1;
      continue;
    }

    if (arg === '--max-pages') {
      options.maxPages = Number.parseInt(args[index + 1], 10);
      index += 1;
      continue;
    }

    if (arg === '--database') {
      options.databasePath = args[index + 1];
      index += 1;
      continue;
    }

    if (!arg.startsWith('--') && !options.url) {
      options.url = arg;
    }
  }

  if (options.maxPages !== undefined && Number.isNaN(options.maxPages)) {
    throw new Error('--max-pages must be an integer.');
  }

  return options;
};

const run = async () => {
  const options = parseArgs(process.argv.slice(2));
  const targetUrl = options.url ?? appConfig.target.baseUrl;

  const agent = new ApplicationDiscoveryAgent({
    databasePath: options.databasePath,
    maxPages: options.maxPages,
  });

  try {
    const result = await agent.crawl(targetUrl);

    console.log(`Application discovery completed for ${result.startUrl}`);
    console.log(`Run ID: ${result.runId}`);
    console.log(`Pages captured: ${result.pageCount}`);
    console.log(`SQLite database: ${options.databasePath ?? appConfig.database.path}`);
  } finally {
    await agent.database.close();
  }
};

run().catch((error) => {
  console.error(`Application discovery failed: ${error.message}`);
  process.exitCode = 1;
});
