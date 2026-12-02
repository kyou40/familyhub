import { expect, test } from '@playwright/test';
import { twoMembers } from './helpers';

// DEC-22/23: "@Dad, where are you?" mentions Dad; the AI asks Dad "Share the location?"
// with his address on one line, and Share posts the location in the chat. Only Dad can answer.
test('mention: @Dad where are you? lets Dad share his location in the chat', async ({ browser }) => {
  const { mum, dad } = await twoMembers(browser);
  // Dad's phone knows where he is (KLCC) and he has allowed location for the app before.
  await dad.context().grantPermissions(['geolocation']);
  await dad.context().setGeolocation({ latitude: 3.1579, longitude: 101.7116 });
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

  // The AI asks Dad, in words, with his address ready to share.
  await expect(dad.getByText('Dad, Mum asked where you are.', { exact: false })).toBeVisible({ timeout: 30_000 });
  await expect(dad.getByText('Share the location?')).toBeVisible();
  await expect(mum.getByText('Asked Dad whether to share their location with Mum. Waiting for Dad.')).toBeVisible({
    timeout: 10_000,
  });
  // Mum cannot answer for Dad.
  await expect(mum.getByRole('button', { name: 'Share', exact: true })).toHaveCount(0);

  await dad.getByRole('button', { name: 'Share', exact: true }).click({ timeout: 20_000 });
  await expect(dad.getByText('You shared your location in the chat.')).toBeVisible();
  // Mum sees the location in the chat with a maps link, and the card's outcome.
  await expect(mum.getByRole('link', { name: 'Open in Maps' })).toBeVisible({ timeout: 10_000 });
  await expect(mum.getByText('Dad shared their location in the chat.')).toBeVisible({ timeout: 10_000 });
});
