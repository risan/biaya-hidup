import { test as base, expect } from '@playwright/test';

export const test = base.extend({
  // Tests never reach another host, such as the statistics or the error tracker, and fail on an error in the page.
  page: async ({ page, baseURL }, use) => {
    const errors = [];

    page.on('pageerror', (error) => errors.push(error.message));
    await page.route(
      (url) => url.origin !== baseURL,
      (route) => route.abort(),
    );
    await use(page);
    expect(errors).toEqual([]);
  },
});

export const PHONE = { width: 390, height: 844 };

export { expect };
