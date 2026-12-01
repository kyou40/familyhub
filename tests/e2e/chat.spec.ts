import { expect, test, type Page } from '@playwright/test';
import { sendMessage, sql, twoMembers } from './helpers';

async function openMenu(page: Page, text: string) {
  const bubble = page.locator('li', { hasText: text }).last();
  await bubble.hover();
  await bubble.getByRole('button', { name: /Message options/ }).click();
}

test('TS-04: a message reaches the other device within 2 seconds; deleting clears the text', async ({ browser }) => {
  const { mum, dad } = await twoMembers(browser);
  await dad.goto('./');
  const text = `Hello from e2e ${Date.now()}`;
  await sendMessage(mum, text);
  await expect(dad.getByText(text)).toBeVisible({ timeout: 2000 });

  await openMenu(mum, text);
  await mum.getByRole('menuitem', { name: 'Delete' }).click();
  await mum.getByRole('button', { name: 'Delete' }).last().click();
  await expect(dad.getByText(text)).toHaveCount(0, { timeout: 5000 });
  expect(sql(`select coalesce(body, '<null>') from public.chat_messages where body = '${text}' or (deleted_at is not null and created_at > now() - interval '5 minutes') order by created_at desc limit 1`)).toBe('<null>');
});

test('TS-05: three pins show for everyone; a fourth asks which to unpin', async ({ browser }) => {
  const { mum, dad } = await twoMembers(browser);
  const stamp = Date.now();
  const notes = [1, 2, 3, 4].map((n) => `Note ${n} ${stamp}`);
  for (const n of notes) await sendMessage(mum, n);
  for (const n of notes.slice(0, 3)) {
    await openMenu(mum, n);
    await mum.getByRole('menuitem', { name: 'Pin' }).click();
  }
  await dad.goto('./');
  const banner = dad.getByRole('region', { name: 'Pinned messages' });
  await expect(banner).toContainText(notes[0]!, { timeout: 5000 });

  await openMenu(mum, notes[3]!);
  await mum.getByRole('menuitem', { name: 'Pin' }).click();
  await expect(mum.getByText('Three messages are already pinned')).toBeVisible();
  await mum.getByRole('radio').first().check();
  await mum.getByRole('button', { name: 'Unpin and pin' }).click();
  await expect(dad.getByRole('region', { name: 'Pinned messages' })).toContainText(notes[3]!, { timeout: 5000 });
});
