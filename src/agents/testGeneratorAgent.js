import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';

const DEFAULT_PLAN_PATH = './reports/test-plans/latest-test-plan.json';
const DEFAULT_OUTPUT_DIR = './generated-tests';

export class TestGeneratorAgent {
  constructor(options = {}) {
    this.planPath = options.planPath ?? DEFAULT_PLAN_PATH;
    this.outputDir = options.outputDir ?? DEFAULT_OUTPUT_DIR;
  }

  async generate(options = {}) {
    const planPath = options.planPath ?? this.planPath;
    const outputDir = resolve(options.outputDir ?? this.outputDir);
    const plan = await this.#readPlan(planPath);
    const files = this.#buildFiles(plan, planPath);

    await mkdir(join(outputDir, 'page-objects'), { recursive: true });
    await mkdir(join(outputDir, 'specs'), { recursive: true });

    const writtenFiles = [];
    for (const file of files) {
      const filePath = join(outputDir, file.path);
      await writeFile(filePath, file.content, 'utf8');
      writtenFiles.push(filePath);
    }

    return {
      planPath,
      outputDir,
      scenarioCount: plan.scenarios.length,
      writtenFiles,
    };
  }

  async #readPlan(planPath) {
    const rawPlan = await readFile(resolve(planPath), 'utf8');
    const plan = JSON.parse(rawPlan);

    if (!Array.isArray(plan.scenarios)) {
      throw new Error(`Test plan ${planPath} does not contain a scenarios array.`);
    }

    return plan;
  }

  #buildFiles(plan, planPath) {
    return [
      {
        path: 'page-objects/application.page.js',
        content: this.#buildPageObject(plan),
      },
      {
        path: 'specs/generated-ui.spec.js',
        content: this.#buildSpec(plan),
      },
      {
        path: 'README.md',
        content: this.#buildGeneratedReadme(plan, planPath),
      },
    ];
  }

  #buildPageObject(plan) {
    const pageScenarios = this.#pageScenarios(plan);
    const pageMethods = pageScenarios
      .map((scenario) => {
        const methodName = this.#pageMethodName(scenario);
        const expectedTitle = this.#titleExpectation(scenario);

        return `  async ${methodName}() {
    await this.page.goto(${JSON.stringify(scenario.source.url)});
    await expect(this.page).toHaveURL(new RegExp(${JSON.stringify(this.#urlPathPattern(scenario.source.url))}));
${expectedTitle ? `    await expect(this.page).toHaveTitle(new RegExp(${JSON.stringify(this.#escapeRegex(expectedTitle))}, 'i'));\n` : ''}  }`;
      })
      .join('\n\n');

    return `import { expect } from '@playwright/test';

export class GeneratedApplicationPage {
  constructor(page) {
    this.page = page;
  }

${pageMethods || '  // Add page navigation methods after generating a plan with page scenarios.'}

  async submitForm({ selector, values }) {
    if (!selector) {
      throw new Error('Form selector is required before this generated test can be executed.');
    }

    for (const [fieldSelector, value] of Object.entries(values ?? {})) {
      await this.page.locator(fieldSelector).fill(value);
    }

    await this.page.locator(selector).evaluate((form) => form.requestSubmit());
  }

  async activateButton(selector) {
    if (!selector) {
      throw new Error('Button selector is required before this generated test can be executed.');
    }

    await this.page.locator(selector).click();
  }
}
`;
  }

  #buildSpec(plan) {
    const imports = `import { test, expect } from '@playwright/test';
import { GeneratedApplicationPage } from '../page-objects/application.page.js';
`;

    const tests = plan.scenarios
      .map((scenario) => this.#buildScenarioTest(scenario))
      .join('\n\n');

    return `${imports}
test.describe('Generated UI test scenarios', () => {
${tests || '  test.fixme(true, \'No scenarios were found in the source test plan.\');'}
});
`;
  }

  #buildScenarioTest(scenario) {
    const title = this.#testTitle(scenario);
    const annotation = `    test.info().annotations.push({
      type: 'generated-from-plan',
      description: ${JSON.stringify(`${scenario.id}: ${scenario.idea}`)},
    });`;

    if (scenario.source?.kind === 'page' && scenario.source.url) {
      return `  test(${JSON.stringify(title)}, async ({ page }) => {
${annotation}
    const application = new GeneratedApplicationPage(page);

    await application.${this.#pageMethodName(scenario)}();
    await expect(page.locator('body')).toBeVisible();
  });`;
    }

    if (scenario.source?.kind === 'form') {
      return `  test(${JSON.stringify(title)}, async ({ page }) => {
    test.fixme(true, 'Form selector and field selector metadata must be added before execution.');
${annotation}
    const application = new GeneratedApplicationPage(page);

    await page.goto(${JSON.stringify(scenario.source.pageUrl)});
    await application.submitForm({ selector: undefined, values: {} });
  });`;
    }

    if (scenario.source?.kind === 'button') {
      return `  test(${JSON.stringify(title)}, async ({ page }) => {
    test.fixme(true, 'Button selector metadata must be added before execution.');
${annotation}
    const application = new GeneratedApplicationPage(page);

    await page.goto(${JSON.stringify(scenario.source.pageUrl)});
    await application.activateButton(undefined);
  });`;
    }

    return `  test(${JSON.stringify(title)}, async () => {
    test.fixme(true, 'Scenario source metadata is not specific enough for executable generation.');
${annotation}
  });`;
  }

  #buildGeneratedReadme(plan, planPath) {
    return `# Generated Tests

Generated from: ${basename(planPath)}

Discovery run: ${plan.metadata?.discoveryRunId ?? 'unknown'}
Scenario count: ${plan.scenarios.length}

The generated files use the Page Object Model. Page-load scenarios are executable when the target application is reachable. Form and button scenarios are marked with \`test.fixme\` until selector metadata is available in the source test plan.
`;
  }

  #pageScenarios(plan) {
    const scenarios = plan.scenarios.filter(
      (scenario) => scenario.source?.kind === 'page' && scenario.source.url,
    );

    return Array.from(
      scenarios.reduce((byPageId, scenario) => {
        const pageId = scenario.source.pageId ?? scenario.source.url;
        const existing = byPageId.get(pageId);

        if (!existing || scenario.type === 'positive') {
          byPageId.set(pageId, scenario);
        }

        return byPageId;
      }, new Map()).values(),
    );
  }

  #pageMethodName(scenario) {
    const id = String(scenario.source?.pageId ?? scenario.id);
    return `openPage${this.#toPascalCase(id)}`;
  }

  #testTitle(scenario) {
    return `[${scenario.type}] ${scenario.title}`;
  }

  #titleExpectation(scenario) {
    const match = scenario.title?.match(/Page loads successfully:\s*(.+)$/i);
    const title = match?.[1]?.trim();

    if (!title || this.#looksLikeUrl(title)) {
      return null;
    }

    return title;
  }

  #toPascalCase(value) {
    const converted = String(value)
      .replace(/[^a-zA-Z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
      .join('');

    return converted || 'Unknown';
  }

  #escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  #urlPathPattern(url) {
    const parsed = new URL(url);
    return this.#escapeRegex(parsed.pathname || '/');
  }

  #looksLikeUrl(value) {
    try {
      new URL(value);
      return true;
    } catch {
      return false;
    }
  }
}
