import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import appConfig from '../config/index.js';
import { createDatabase } from '../database/sqliteDatabase.js';

const DEFAULT_OUTPUT_PATH = './reports/test-plans/latest-test-plan.json';

export class TestPlanningAgent {
  constructor(options = {}) {
    this.database = options.database ?? createDatabase(options.databasePath);
    this.outputPath = options.outputPath ?? DEFAULT_OUTPUT_PATH;
  }

  async createPlan(options = {}) {
    const metadata = await this.#readDiscoveryMetadata(options.runId);
    const generatedAt = new Date().toISOString();

    const plan = {
      metadata: {
        generatedAt,
        sourceDatabase: this.database.databasePath,
        discoveryRunId: metadata.run.id,
        startUrl: metadata.run.start_url,
        pageCount: metadata.pages.length,
        formCount: metadata.forms.length,
        buttonCount: metadata.buttons.length,
      },
      scenarios: [
        ...this.#buildPageScenarios(metadata.pages),
        ...this.#buildFormScenarios(metadata.forms),
        ...this.#buildButtonScenarios(metadata.buttons),
      ],
      notes: [
        'This file contains test ideas only.',
        'No Playwright test code has been generated.',
      ],
    };

    await this.#writePlan(plan, options.outputPath ?? this.outputPath);

    return plan;
  }

  async #readDiscoveryMetadata(runId) {
    const run = runId
      ? await this.database.get('SELECT * FROM discovery_runs WHERE id = ?', [runId])
      : await this.database.get(
        'SELECT * FROM discovery_runs WHERE status = ? ORDER BY id DESC LIMIT 1',
        ['completed'],
      );

    if (!run) {
      throw new Error(runId
        ? `Discovery run ${runId} was not found.`
        : 'No completed discovery run was found.');
    }

    const pages = await this.database.all(
      'SELECT * FROM discovered_pages WHERE run_id = ? ORDER BY id ASC',
      [run.id],
    );

    const pageIds = pages.map((page) => page.id);
    const forms = pageIds.length > 0
      ? await this.database.all(
        `SELECT forms.*, pages.url AS page_url, pages.title AS page_title
         FROM discovered_forms forms
         JOIN discovered_pages pages ON pages.id = forms.page_id
         WHERE forms.page_id IN (${pageIds.map(() => '?').join(',')})
         ORDER BY forms.id ASC`,
        pageIds,
      )
      : [];

    const buttons = pageIds.length > 0
      ? await this.database.all(
        `SELECT buttons.*, pages.url AS page_url, pages.title AS page_title
         FROM discovered_buttons buttons
         JOIN discovered_pages pages ON pages.id = buttons.page_id
         WHERE buttons.page_id IN (${pageIds.map(() => '?').join(',')})
         ORDER BY buttons.id ASC`,
        pageIds,
      )
      : [];

    return {
      run,
      pages: pages.map((page) => ({
        ...page,
        metadata: this.#parseJson(page.metadata_json, {}),
      })),
      forms: forms.map((form) => ({
        ...form,
        fields: this.#parseJson(form.fields_json, []),
        metadata: this.#parseJson(form.metadata_json, {}),
      })),
      buttons: buttons.map((button) => ({
        ...button,
        metadata: this.#parseJson(button.metadata_json, {}),
      })),
    };
  }

  #buildPageScenarios(pages) {
    return pages.flatMap((page) => [
      {
        id: `page-${page.id}-positive-load`,
        type: 'positive',
        title: `Page loads successfully: ${page.title || page.url}`,
        source: { kind: 'page', pageId: page.id, url: page.url },
        idea: 'Verify the page loads with a successful status, expected title, and primary headings visible.',
        priority: 'high',
      },
      {
        id: `page-${page.id}-negative-invalid-state`,
        type: 'negative',
        title: `Page handles invalid navigation state: ${page.title || page.url}`,
        source: { kind: 'page', pageId: page.id, url: page.url },
        idea: 'Attempt unsupported query parameters or malformed route state and verify the page fails gracefully.',
        priority: 'medium',
      },
    ]);
  }

  #buildFormScenarios(forms) {
    return forms.flatMap((form) => {
      const fieldSummary = this.#summarizeFields(form.fields);
      const formName = form.name || form.selector || `form ${form.id}`;

      return [
        {
          id: `form-${form.id}-positive-submit`,
          type: 'positive',
          title: `Submit valid data for ${formName}`,
          source: {
            kind: 'form',
            formId: form.id,
            pageId: form.page_id,
            pageUrl: form.page_url,
          },
          idea: `Populate ${fieldSummary} with valid values and verify the expected submit behavior.`,
          priority: 'high',
        },
        {
          id: `form-${form.id}-negative-required-validation`,
          type: 'negative',
          title: `Validate required and invalid values for ${formName}`,
          source: {
            kind: 'form',
            formId: form.id,
            pageId: form.page_id,
            pageUrl: form.page_url,
          },
          idea: 'Submit the form with missing required fields, malformed values, and disabled controls where applicable.',
          priority: 'high',
        },
        {
          id: `form-${form.id}-boundary-input-lengths`,
          type: 'boundary',
          title: `Check boundary input values for ${formName}`,
          source: {
            kind: 'form',
            formId: form.id,
            pageId: form.page_id,
            pageUrl: form.page_url,
          },
          idea: 'Use empty strings, single-character values, maximum expected lengths, very long strings, and edge numeric/date values.',
          priority: 'medium',
        },
      ];
    });
  }

  #buildButtonScenarios(buttons) {
    return buttons.flatMap((button) => {
      const label = button.text || button.metadata.ariaLabel || button.selector || `button ${button.id}`;

      return [
        {
          id: `button-${button.id}-positive-action`,
          type: 'positive',
          title: `Activate button: ${label}`,
          source: {
            kind: 'button',
            buttonId: button.id,
            pageId: button.page_id,
            pageUrl: button.page_url,
          },
          idea: 'Click the button and verify the intended UI change, navigation, submission, or confirmation state.',
          priority: button.disabled ? 'low' : 'medium',
        },
        {
          id: `button-${button.id}-negative-disabled-or-repeat`,
          type: 'negative',
          title: `Validate guarded button behavior: ${label}`,
          source: {
            kind: 'button',
            buttonId: button.id,
            pageId: button.page_id,
            pageUrl: button.page_url,
          },
          idea: 'Verify disabled, repeated-click, and invalid precondition behavior does not create duplicate or unsafe actions.',
          priority: 'medium',
        },
      ];
    });
  }

  #summarizeFields(fields) {
    if (!fields.length) {
      return 'the form fields';
    }

    return fields
      .map((field) => field.label || field.name || field.placeholder || field.selector || field.type)
      .slice(0, 5)
      .join(', ');
  }

  #parseJson(value, fallback) {
    try {
      return JSON.parse(value);
    } catch {
      return fallback;
    }
  }

  async #writePlan(plan, outputPath) {
    const targetPath = resolve(outputPath);
    await mkdir(dirname(targetPath), { recursive: true });
    await writeFile(targetPath, `${JSON.stringify(plan, null, 2)}\n`, 'utf8');
  }
}
