import { expect, test } from '@playwright/test';
import { twoMembers } from './helpers';

// DEC-22: "@Dad, where are you?" mentions Dad, and the AI asks Dad, in words,
// whether he wants to share his location with Mum. Only Dad can answer.
test('mention: @Dad where are you? asks Dad to share his location', async ({ browser }) => {
  const { mum, dad } = await twoMembers(browser);
  await dad.goto('./');
  await mum.goto('./');

  const box = mum.getByRole('textbox', { name: 'Message' });
  await box.click();
  await box.pressSequentially('@Da');
  await expect(mum.getByRole('option', { name: /Dad Tan/ })).toBeVisible();
  await box.press('Enter');
  await expect(box).toHaveValue('@Dad Tan ');
  await box.pressSequentially('where are you?');
  await box.press('Enter');

  // Mum's message reaches Dad with the mention highlighted, and the AI card follows.
  const ask = dad.getByText('Dad, Mum asked where you are. Would you like to share your location with Mum?');
  await expect(ask).toBeVisible({ timeout: 30_000 });
  await expect(mum.getByText('Asked Dad whether to share their location with Mum. Waiting for Dad.')).toBeVisible({
    timeout: 10_000,
  });
  // Mum cannot answer for Dad.
  await expect(mum.getByRole('button', { name: 'Share my location' })).toHaveCount(0);

  await dad.getByRole('button', { name: 'Not now' }).click();
  await expect(dad.getByText('You chose not to share right now.')).toBeVisible();
  await expect(mum.getByText('Dad chose not to share right now.')).toBeVisible({ timeout: 10_000 });
});
