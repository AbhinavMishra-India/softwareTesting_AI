import appConfig from './config/index.js';

function main() {
  console.log('AI software testing framework scaffold is ready.');
  console.log(`Target base URL: ${appConfig.target.baseUrl}`);
  console.log(`Ollama model: ${appConfig.ollama.model}`);
  console.log(`SQLite database: ${appConfig.database.path}`);
}

main();
