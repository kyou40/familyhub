import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { createFamily, signUpAndVerify, uniqueEmail } from './helpers';

// DEC-41: an iPhone photo (HEIC) can be added in a browser that cannot open HEIC itself
// (Chromium here), so it is converted in the page before it is shrunk to JPEG.
const HEIC = fileURLToPath(new URL('./fixtures/sunny.heic', import.meta.url));

test('DEC-41: a HEIC photo is added to the album in a browser without HEIC support', async ({ page }) => {
  await signUpAndVerify(page, { name: 'Mum Lee', email: uniqueEmail('mum') });
  await createFamily(page, `E2E heic ${Date.now()}`);
  await page.goto('album');
  await page.locator('input[type="file"]').setInputFiles(HEIC);
  await expect(page.locator('main img').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/could not be added/)).toHaveCount(0);
});
