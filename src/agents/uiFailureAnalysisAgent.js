import { access, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const DEFAULT_OUTPUT_PATH = './reports/failure-analysis/latest-analysis.json';

export class UIFailureAnalysisAgent {
  constructor(options = {}) {
    this.outputPath = options.outputPath ?? DEFAULT_OUTPUT_PATH;
  }

  async analyze(options = {}) {
    const errorText = await this.#resolveErrorText(options);
    const screenshot = await this.#readScreenshotMetadata(options.screenshotPath);
    const classification = this.#classifyFailure(errorText);

    const analysis = {
      analyzedAt: new Date().toISOString(),
      inputs: {
        hasError: Boolean(errorText),
        screenshotPath: options.screenshotPath ?? null,
      },
      probableCause: classification.probableCause,
      confidence: classification.confidence,
      evidence: {
        errorSignals: classification.signals,
        screenshot,
      },
      locatorFix: classification.locatorFix,
      testFix: classification.testFix,
      notes: [
        'Analysis is based on Playwright error text and screenshot file metadata.',
        'Screenshot visual inspection can be added later with an image-capable model.',
      ],
    };

    if (options.outputPath ?? this.outputPath) {
      await this.#writeAnalysis(analysis, options.outputPath ?? this.outputPath);
    }

    return analysis;
  }

  async #resolveErrorText(options) {
    if (options.errorFile) {
      return readFile(resolve(options.errorFile), 'utf8');
    }

    return options.errorText ?? '';
  }

  async #readScreenshotMetadata(screenshotPath) {
    if (!screenshotPath) {
      return {
        provided: false,
        exists: false,
      };
    }

    const resolvedPath = resolve(screenshotPath);

    try {
      await access(resolvedPath);
      const fileStats = await stat(resolvedPath);

      return {
        provided: true,
        exists: true,
        path: resolvedPath,
        sizeBytes: fileStats.size,
      };
    } catch {
      return {
        provided: true,
        exists: false,
        path: resolvedPath,
      };
    }
  }

  #classifyFailure(errorText) {
    const normalized = errorText.toLowerCase();
    const rules = [
      {
        name: 'generated-test-syntax',
        matchAny: ['syntaxerror', 'expecting unicode escape sequence', 'no tests found'],
        probableCause: 'The generated Playwright test file could not be parsed, so Playwright did not discover runnable tests.',
        confidence: 'high',
        locatorFix: 'No locator change is needed until the generated JavaScript syntax is valid.',
        testFix: 'Regenerate the tests after fixing the generator escaping logic, then run node --check on generated page objects and specs before execution.',
      },
      {
        name: 'locator-timeout',
        match: ['locator', 'timeout'],
        probableCause: 'The test could not find or interact with the target element before the timeout.',
        confidence: 'high',
        locatorFix: 'Prefer a resilient user-facing locator such as getByRole, getByLabel, getByPlaceholder, or getByTestId. Avoid brittle CSS chains and nth-child selectors.',
        testFix: 'Wait for the page state that reveals the element, assert visibility before interaction, and confirm the test navigates to the correct page.',
      },
      {
        name: 'strict-mode',
        match: ['strict mode violation'],
        probableCause: 'The locator matched more than one element, so Playwright could not choose a unique target.',
        confidence: 'high',
        locatorFix: 'Make the locator unique by adding an accessible name, narrowing within a parent region, or using filter({ hasText }) where appropriate.',
        testFix: 'Add an assertion for the expected count or scope the action to the intended section before clicking/filling.',
      },
      {
        name: 'navigation-timeout',
        match: ['page.goto', 'timeout'],
        probableCause: 'The page navigation did not finish within the configured timeout.',
        confidence: 'high',
        locatorFix: 'No locator change is likely needed unless the failing step happened after navigation.',
        testFix: 'Verify the URL is reachable, increase navigation timeout only if the app is legitimately slow, and wait for domcontentloaded or a stable app-specific marker.',
      },
      {
        name: 'expect-timeout',
        match: ['expect', 'timeout'],
        probableCause: 'An assertion waited for a UI condition that never became true.',
        confidence: 'medium',
        locatorFix: 'Check that the assertion locator points to the visible user-facing element, not a hidden template or duplicate node.',
        testFix: 'Assert the prerequisite action succeeded, wait for the relevant network/UI state, and update expected text/state if the product behavior changed.',
      },
      {
        name: 'element-not-visible',
        match: ['not visible'],
        probableCause: 'The element exists in the DOM but is hidden, covered, collapsed, or not yet ready for interaction.',
        confidence: 'high',
        locatorFix: 'Target the visible control by role/name or scope the locator to the active dialog/panel.',
        testFix: 'Open the required panel/modal first, wait for animations to finish, and assert visibility before interaction.',
      },
      {
        name: 'element-detached',
        match: ['detached from the dom'],
        probableCause: 'The app re-rendered while the test was trying to interact with an element.',
        confidence: 'high',
        locatorFix: 'Use Playwright locators instead of element handles so the target is resolved at action time.',
        testFix: 'Wait for the UI to settle after the triggering action, then retry the interaction through a fresh locator.',
      },
      {
        name: 'network-or-browser',
        matchAny: ['net::', 'browser has been closed', 'target page, context or browser has been closed'],
        probableCause: 'The failure appears related to network loading or browser/page lifecycle rather than a bad locator.',
        confidence: 'medium',
        locatorFix: 'No locator change is likely needed.',
        testFix: 'Check app availability, test isolation, teardown timing, and whether the page is closed before pending actions finish.',
      },
    ];

    const matchedRule = rules.find((rule) => {
      if (rule.matchAny) {
        return rule.matchAny.some((signal) => normalized.includes(signal));
      }

      return rule.match.every((signal) => normalized.includes(signal));
    });

    if (matchedRule) {
      return {
        probableCause: matchedRule.probableCause,
        confidence: matchedRule.confidence,
        signals: matchedRule.match ?? matchedRule.matchAny,
        locatorFix: matchedRule.locatorFix,
        testFix: matchedRule.testFix,
      };
    }

    return {
      probableCause: 'The failure does not match a known Playwright UI failure pattern.',
      confidence: 'low',
      signals: [],
      locatorFix: 'Review the failing step and prefer role, label, placeholder, text, or test-id locators over implementation-specific selectors.',
      testFix: 'Reproduce the failure with trace viewer, verify the expected page state, and add explicit assertions around the action that fails.',
    };
  }

  async #writeAnalysis(analysis, outputPath) {
    const targetPath = resolve(outputPath);
    await mkdir(dirname(targetPath), { recursive: true });
    await writeFile(targetPath, `${JSON.stringify(analysis, null, 2)}\n`, 'utf8');
  }
}
