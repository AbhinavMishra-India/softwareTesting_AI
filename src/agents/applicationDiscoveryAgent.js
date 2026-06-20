import { chromium } from 'playwright';
import appConfig from '../config/index.js';
import { createDatabase } from '../database/sqliteDatabase.js';
import { initializeDiscoverySchema } from '../database/discoverySchema.js';

const DEFAULT_MAX_PAGES = 25;

export class ApplicationDiscoveryAgent {
  constructor(options = {}) {
    this.database = options.database ?? createDatabase(options.databasePath);
    this.maxPages = options.maxPages ?? DEFAULT_MAX_PAGES;
    this.sameOrigin = options.sameOrigin ?? true;
    this.headless = options.headless ?? appConfig.playwright.headless;
    this.navigationTimeoutMs = options.navigationTimeoutMs ?? appConfig.playwright.timeoutMs;
  }

  async crawl(startUrl) {
    const normalizedStartUrl = this.#normalizeStartUrl(startUrl);
    await initializeDiscoverySchema(this.database);

    const run = await this.#createRun(normalizedStartUrl);
    const browser = await chromium.launch({ headless: this.headless });
    const context = await browser.newContext({ baseURL: normalizedStartUrl });
    const queue = [normalizedStartUrl];
    const visited = new Set();
    const pages = [];
    let runError = null;

    try {
      while (queue.length > 0 && visited.size < this.maxPages) {
        const url = queue.shift();

        if (!url || visited.has(url)) {
          continue;
        }

        visited.add(url);

        const page = await context.newPage();
        try {
          const capturedPage = await this.#capturePage({
            page,
            runId: run.id,
            url,
            startUrl: normalizedStartUrl,
          });

          pages.push(capturedPage);

          for (const link of capturedPage.links) {
            if (!visited.has(link) && !queue.includes(link) && visited.size + queue.length < this.maxPages) {
              queue.push(link);
            }
          }
        } finally {
          await page.close();
        }
      }

      await this.#completeRun(run.id, 'completed');
    } catch (error) {
      runError = error;
      await this.#completeRun(run.id, 'failed', error.message);
      throw error;
    } finally {
      await browser.close();
    }

    return {
      runId: run.id,
      startUrl: normalizedStartUrl,
      status: runError ? 'failed' : 'completed',
      pageCount: pages.length,
      pages,
    };
  }

  async #capturePage({ page, runId, url, startUrl }) {
    const response = await page.goto(url, {
      waitUntil: 'domcontentloaded',
      timeout: this.navigationTimeoutMs,
    });

    const metadata = await page.evaluate(() => {
      const text = (value) => value?.trim().replace(/\s+/g, ' ') ?? '';

      const getSelector = (element) => {
        if (element.id) {
          return `#${CSS.escape(element.id)}`;
        }

        const parts = [];
        let current = element;

        while (current && current.nodeType === Node.ELEMENT_NODE && parts.length < 5) {
          let selector = current.nodeName.toLowerCase();

          if (current.classList.length > 0) {
            selector += `.${Array.from(current.classList).slice(0, 2).map((item) => CSS.escape(item)).join('.')}`;
          }

          const parent = current.parentElement;
          if (parent) {
            const siblings = Array.from(parent.children).filter(
              (child) => child.nodeName === current.nodeName,
            );

            if (siblings.length > 1) {
              selector += `:nth-of-type(${siblings.indexOf(current) + 1})`;
            }
          }

          parts.unshift(selector);
          current = parent;
        }

        return parts.join(' > ');
      };

      const getFieldLabel = (field) => {
        if (field.id) {
          const label = document.querySelector(`label[for="${CSS.escape(field.id)}"]`);
          if (label) {
            return text(label.textContent);
          }
        }

        return text(field.closest('label')?.textContent);
      };

      const links = Array.from(document.querySelectorAll('a[href]')).map((link) => link.href);

      const forms = Array.from(document.forms).map((form) => ({
        selector: getSelector(form),
        action: form.action || window.location.href,
        method: (form.method || 'get').toUpperCase(),
        name: form.getAttribute('name') || '',
        id: form.id || '',
        fields: Array.from(form.querySelectorAll('input, select, textarea')).map((field) => ({
          selector: getSelector(field),
          tagName: field.tagName.toLowerCase(),
          type: field.getAttribute('type') || field.tagName.toLowerCase(),
          name: field.getAttribute('name') || '',
          id: field.id || '',
          placeholder: field.getAttribute('placeholder') || '',
          label: getFieldLabel(field),
          required: field.hasAttribute('required'),
          disabled: field.hasAttribute('disabled'),
        })),
      }));

      const buttons = Array.from(
        document.querySelectorAll('button, input[type="button"], input[type="submit"], input[type="reset"], [role="button"]'),
      ).map((button) => ({
        selector: getSelector(button),
        text: text(button.innerText || button.value || button.getAttribute('aria-label')),
        type: button.getAttribute('type') || button.getAttribute('role') || '',
        tagName: button.tagName.toLowerCase(),
        id: button.id || '',
        name: button.getAttribute('name') || '',
        ariaLabel: button.getAttribute('aria-label') || '',
        disabled: button.hasAttribute('disabled') || button.getAttribute('aria-disabled') === 'true',
      }));

      return {
        title: document.title,
        url: window.location.href,
        path: window.location.pathname,
        headings: Array.from(document.querySelectorAll('h1, h2')).map((heading) => ({
          level: heading.tagName.toLowerCase(),
          text: text(heading.textContent),
        })),
        links,
        forms,
        buttons,
      };
    });

    const crawledLinks = this.#filterCrawlLinks(metadata.links, startUrl);
    const pageId = await this.#storePage({
      runId,
      url: metadata.url,
      title: metadata.title,
      statusCode: response?.status() ?? null,
      metadata: {
        path: metadata.path,
        headings: metadata.headings,
        linkCount: metadata.links.length,
      },
    });

    for (const form of metadata.forms) {
      await this.#storeForm(pageId, form);
    }

    for (const button of metadata.buttons) {
      await this.#storeButton(pageId, button);
    }

    return {
      id: pageId,
      url: metadata.url,
      title: metadata.title,
      statusCode: response?.status() ?? null,
      formCount: metadata.forms.length,
      buttonCount: metadata.buttons.length,
      links: crawledLinks,
    };
  }

  async #createRun(startUrl) {
    const result = await this.database.run(
      'INSERT INTO discovery_runs (start_url, status, started_at) VALUES (?, ?, ?)',
      [startUrl, 'running', new Date().toISOString()],
    );

    return { id: result.lastID };
  }

  async #completeRun(runId, status, error = null) {
    await this.database.run(
      'UPDATE discovery_runs SET status = ?, completed_at = ?, error = ? WHERE id = ?',
      [status, new Date().toISOString(), error, runId],
    );
  }

  async #storePage({ runId, url, title, statusCode, metadata }) {
    const result = await this.database.run(
      `INSERT INTO discovered_pages
        (run_id, url, title, status_code, metadata_json, discovered_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [runId, url, title, statusCode, JSON.stringify(metadata), new Date().toISOString()],
    );

    return result.lastID;
  }

  async #storeForm(pageId, form) {
    await this.database.run(
      `INSERT INTO discovered_forms
        (page_id, selector, action, method, name, fields_json, metadata_json, discovered_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        pageId,
        form.selector,
        form.action,
        form.method,
        form.name,
        JSON.stringify(form.fields),
        JSON.stringify({ id: form.id, fieldCount: form.fields.length }),
        new Date().toISOString(),
      ],
    );
  }

  async #storeButton(pageId, button) {
    await this.database.run(
      `INSERT INTO discovered_buttons
        (page_id, selector, text, type, tag_name, disabled, metadata_json, discovered_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        pageId,
        button.selector,
        button.text,
        button.type,
        button.tagName,
        button.disabled ? 1 : 0,
        JSON.stringify({
          id: button.id,
          name: button.name,
          ariaLabel: button.ariaLabel,
        }),
        new Date().toISOString(),
      ],
    );
  }

  #filterCrawlLinks(links, startUrl) {
    const start = new URL(startUrl);

    return Array.from(new Set(links))
      .map((link) => {
        try {
          const parsed = new URL(link, startUrl);
          parsed.hash = '';
          return parsed;
        } catch {
          return null;
        }
      })
      .filter((link) => link && ['http:', 'https:'].includes(link.protocol))
      .filter((link) => !this.sameOrigin || link.origin === start.origin)
      .map((link) => link.toString());
  }

  #normalizeStartUrl(startUrl) {
    const suppliedUrl = startUrl ?? appConfig.target.baseUrl;
    const parsed = new URL(suppliedUrl);
    parsed.hash = '';
    return parsed.toString();
  }
}
