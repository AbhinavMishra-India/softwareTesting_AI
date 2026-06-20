import { expect } from '@playwright/test';

export class GeneratedApplicationPage {
  constructor(page) {
    this.page = page;
  }

  async openPage2() {
    await this.page.goto("https://www.amazon.in/");
    await expect(this.page).toHaveURL(new RegExp("/"));
  }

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
