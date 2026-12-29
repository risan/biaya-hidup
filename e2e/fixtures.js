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

// Picks from a SelectBox or a ComboBox. These are lists of their own, and not a <select>.
export async function choose(box, name) {
  const page = box.page();

  // Some parts start when the reader scrolls to them.
  await box.scrollIntoViewIfNeeded();
  await expect(page.locator('astro-island[ssr]', { has: box })).toHaveCount(0);
  await box.click();
  await page.getByRole('option', { name, exact: true }).click();
}

// Opens a page, and uses it before its scripts start, as on a slow phone.
export async function useEarly(page, path, script, use) {
  let start;
  const held = new Promise((resolve) => {
    start = resolve;
  });

  await page.route(script, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(path, { waitUntil: 'commit' });
  await use();
  await expect(page.locator('astro-island[ssr]')).not.toHaveCount(0);
  start();
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}
