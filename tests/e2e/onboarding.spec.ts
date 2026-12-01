import { expect, test } from '@playwright/test';
import { createFamily, createInvite, signUpAndVerify, sql, twoMembers, uniqueEmail } from './helpers';

test('TS-01: register, verify, create a family, invite and join in under 3 minutes', async ({ browser }) => {
  const started = Date.now();
  const { mum, dad } = await twoMembers(browser);
  for (const page of [mum, dad]) {
    await page.goto('settings');
    await expect(page.getByText('Mum Tan', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('Dad Tan', { exact: false }).first()).toBeVisible();
  }
  expect(Date.now() - started).toBeLessThan(180_000);
});

test('TS-02: expired, revoked and used invites are each refused with their own message', async ({ browser }) => {
  const mum = await (await browser.newContext()).newPage();
  await signUpAndVerify(mum, { name: 'Mum Lim', email: uniqueEmail('mum') });
  await createFamily(mum, `E2E invites ${Date.now()}`);
  const expired = await createInvite(mum);
  const revoked = await createInvite(mum);
  const used = await createInvite(mum);
  sql(`update public.invites set expires_at = now() - interval '1 minute' where code = '${expired}'`);
  sql(`update public.invites set revoked_at = now() where code = '${revoked}'`);
  sql(`update public.invites set used_at = now() where code = '${used}'`);

  const kid = await (await browser.newContext()).newPage();
  await signUpAndVerify(kid, { name: 'Kid Lim', email: uniqueEmail('kid') });
  const cases: [string, RegExp][] = [
    [expired, /has expired/],
    [revoked, /was cancelled/],
    [used, /already been used/],
  ];
  for (const [code, message] of cases) {
    await kid.goto(`join/${code}`);
    await expect(kid.getByRole('alert')).toHaveText(message);
  }
});
