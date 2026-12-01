/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { createFamily, signUpAndVerify, uniqueEmail } from './helpers';

const PAGES = ['./', 'dashboard', 'calendar', 'settings'];

async function critical(page: import('@playwright/test').Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return results.violations.filter((v) => v.impact === 'critical').map((v) => `${v.id}: ${v.help}`);
}

test('axe finds no critical violations on the main pages and login', async ({ page, browser }) => {
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto('login');
  expect(await critical(visitor)).toEqual([]);

  await signUpAndVerify(page, { name: 'Mum Ong', email: uniqueEmail('mum') });
  await createFamily(page, `E2E a11y ${Date.now()}`);
  for (const path of PAGES) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    expect(await critical(page), path).toEqual([]);
  }
});

test('TS-20: extra large text at 320 px has no horizontal scrolling', async ({ page }) => {
  await signUpAndVerify(page, { name: 'Gran Ong', email: uniqueEmail('gran') });
  await createFamily(page, `E2E large ${Date.now()}`);
  await page.goto('settings');
  await page.getByRole('radio', { name: /Extra large/ }).check();
  await page.setViewportSize({ width: 320, height: 720 });
  for (const path of PAGES) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${path} scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(0);
  }
});
