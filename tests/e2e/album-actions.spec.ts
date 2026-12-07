import { expect, test, type Page } from '@playwright/test';
import { createFamily, signUpAndVerify, uniqueEmail } from './helpers';

// DEC-47: from the album viewer a member forwards a photo to the chat, replies in the
// chat with it, and (as the person who added it) turns it.

/** A 400 x 200 JPEG drawn in the page: wide, so a quarter turn shows. */
async function wideJpeg(page: Page): Promise<Buffer> {
  const data = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 400;
    c.height = 200;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 0, 400, 200);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(0, 0, 100, 200);
    return c.toDataURL('image/jpeg', 0.9).split(',')[1]!;
  });
  return Buffer.from(data, 'base64');
}

const openFirstPhoto = async (page: Page) => {
  await page.getByRole('button', { name: /added by/ }).first().click();
  await expect(page.getByRole('dialog').locator('img')).toBeVisible();
};

test('DEC-47: forward, reply in chat with, and turn an album photo', async ({ page }) => {
  await signUpAndVerify(page, { name: 'Mum Lee', email: uniqueEmail('mum') });
  await createFamily(page, `E2E album actions ${Date.now()}`);
  await page.goto('album');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'wide.jpg',
    mimeType: 'image/jpeg',
    buffer: await wideJpeg(page),
  });
  await expect(page.locator('main img').first()).toBeVisible({ timeout: 30_000 });

  // Forward: straight into the chat, no text.
  await openFirstPhoto(page);
  await page.getByRole('button', { name: 'Forward to chat' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Sent to the family chat.' })).toBeVisible();
  await page.keyboard.press('Escape');

  // Reply in chat: Home opens with the photo in the tray; the member adds a message.
  await openFirstPhoto(page);
  await page.getByRole('button', { name: 'Reply in chat' }).click();
  await expect(page).toHaveURL(/\/familyhub\/?$/);
  const tray = page.getByRole('list', { name: 'Photos and videos to send' });
  await expect(tray.getByRole('listitem')).toHaveCount(1);
  await page.keyboard.type('Remember this beach?');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Remember this beach?')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Open photo' })).toHaveCount(2, { timeout: 30_000 });

  // Edit: a quarter turn makes the wide photo tall.
  await page.goto('album');
  await openFirstPhoto(page);
  await page.getByRole('button', { name: 'Edit' }).click();
  const editor = page.getByRole('dialog', { name: 'Edit photo' });
  await editor.getByRole('button', { name: 'Turn right' }).click();
  await editor.getByRole('button', { name: 'Save' }).click();
  await expect(editor).toHaveCount(0, { timeout: 30_000 });
  const viewerImg = page.getByRole('dialog').locator('img');
  await expect
    .poll(async () => viewerImg.evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight]), { timeout: 30_000 })
    .toEqual([200, 400]);
});
