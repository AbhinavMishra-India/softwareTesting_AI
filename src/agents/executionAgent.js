import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const DEFAULT_CONFIG_PATH = './playwright.generated.config.js';
const DEFAULT_REPORT_DIR = './reports/generated-playwright-html';
const DEFAULT_ARTIFACT_DIR = './reports/generated-playwright-artifacts';
const DEFAULT_JSON_RESULTS_PATH = './reports/generated-playwright-results/results.json';

export class ExecutionAgent {
  constructor(options = {}) {
    this.configPath = options.configPath ?? DEFAULT_CONFIG_PATH;
    this.reportDir = options.reportDir ?? DEFAULT_REPORT_DIR;
    this.artifactDir = options.artifactDir ?? DEFAULT_ARTIFACT_DIR;
    this.jsonResultsPath = options.jsonResultsPath ?? DEFAULT_JSON_RESULTS_PATH;
    this.testPath = options.testPath;
  }

  async execute(options = {}) {
    const configPath = options.configPath ?? this.configPath;
    const testPath = options.testPath ?? this.testPath;

    await mkdir(resolve(this.reportDir), { recursive: true });
    await mkdir(resolve(this.artifactDir), { recursive: true });
    await mkdir(dirname(resolve(this.jsonResultsPath)), { recursive: true });

    const args = ['playwright', 'test', '--config', configPath];
    if (testPath) {
      args.push(testPath);
    }

    const exitCode = await this.#runCommand('npx', args);

    return {
      exitCode,
      passed: exitCode === 0,
      configPath,
      testPath: testPath ?? 'generated-tests/specs',
      htmlReportDir: this.reportDir,
      artifactDir: this.artifactDir,
      jsonResultsPath: this.jsonResultsPath,
    };
  }

  #runCommand(command, args) {
    return new Promise((resolvePromise, reject) => {
      const child = spawn(command, args, {
        stdio: 'inherit',
        shell: process.platform === 'win32',
      });

      child.on('error', reject);
      child.on('close', (code) => {
        resolvePromise(code ?? 1);
      });
    });
  }
}
