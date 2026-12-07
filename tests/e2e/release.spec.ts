import { expect, test } from '@playwright/test';
import { createFamily, signUpAndVerify, uniqueEmail } from './helpers';

// DEC-40: a tab opened before a release asks for page files the release removed. The app
// reloads itself once and the page opens, instead of going white until a manual refresh.
test('a page whose file is gone after a release reloads once and opens, no white page', async ({ page }) => {
  test.setTimeout(120_000);
  await signUpAndVerify(page, { name: 'Mum Tan', email: uniqueEmail('mum') });
  await createFamily(page, 'Release family');

  let refused = 0;
  await page.route(/DashboardPage/, async (route) => {
    if (refused === 0) {
      refused += 1;
      await route.fulfill({ status: 404, contentType: 'text/html', body: '<!doctype html><title>404</title>' });
    } else {
      await route.continue();
    }
  });
  const loads: string[] = [];
  page.on('load', () => loads.push(page.url()));

  await page.getByRole('link', { name: 'Dashboard' }).first().click();
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible({ timeout: 30_000 });
  expect(refused).toBe(1);
  expect(loads.length).toBe(1); // reloaded itself once
});
