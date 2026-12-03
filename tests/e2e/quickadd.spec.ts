import { expect, test } from '@playwright/test';
import { createFamily, signUpAndVerify, uniqueEmail } from './helpers';

// Runs with the fake AI (supabase functions serve with AI_FAKE=1), so it needs no key.
test('TS-13: quick-add previews the event in words; Cancel saves nothing and Add saves it', async ({ page }) => {
  await signUpAndVerify(page, { name: 'Mum Ng', email: uniqueEmail('mum') });
  await createFamily(page, `E2E quick-add ${Date.now()}`);
  await page.goto('calendar');

  const box = page.getByLabel('Add with a sentence');
  const preview = page.getByRole('region', { name: 'Suggested event' });

  await box.fill('dinner next Saturday at 7 PM');
  const started = Date.now();
  await page.getByRole('button', { name: 'Add with AI' }).click();
  await expect(preview).toContainText(/Dinner, Saturday \d+ \w+, 7:00 PM/);
  expect(Date.now() - started).toBeLessThan(5000);
  await preview.getByRole('button', { name: 'Cancel' }).click();
  await expect(preview).toHaveCount(0);
  await expect(page.locator('main').getByText('Dinner', { exact: true })).toHaveCount(0);

  await box.fill('dinner next Saturday at 7 PM');
  await page.getByRole('button', { name: 'Add with AI' }).click();
  await preview.getByRole('button', { name: 'Add' }).click();
  // No pop-up confirms it (DEC-25): the preview closes and the event is listed.
  await expect(preview).toHaveCount(0);
  await page.getByRole('button', { name: 'Agenda' }).click();
  await expect(page.locator('main').getByText('Dinner', { exact: true }).first()).toBeVisible();
});
