// Shared steps for the end-to-end journeys. Local stack only: test addresses end in
// @e2e.test, the registration code is the local one, and email links come from Mailpit.
import { execFileSync } from 'node:child_process';
import { expect, type Browser, type Page } from '@playwright/test';

export const PASSWORD = 'garden2026';
export const REGISTRATION_CODE = process.env.E2E_REGISTRATION_CODE ?? 'local-family-code';
const MAILPIT = 'http://127.0.0.1:54324/api/v1';

export const uniqueEmail = (who: string) => `${who}-${Date.now()}-${Math.floor(Math.random() * 1e4)}@e2e.test`;

/** Runs SQL on the local database (for set-up that has no UI, such as expiring an invite). */
export function sql(query: string): string {
  return execFileSync('docker', ['exec', 'supabase_db_familyhub', 'psql', '-U', 'postgres', '-At', '-c', query], {
    encoding: 'utf8',
  }).trim();
}

async function verificationLink(email: string): Promise<string> {
  for (let i = 0; i < 30; i++) {
    const search = (await (await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:${email}`)}`)).json()) as {
      messages: { ID: string }[];
    };
    const id = search.messages[0]?.ID;
    if (id) {
      const msg = (await (await fetch(`${MAILPIT}/message/${id}`)).json()) as { HTML?: string; Text?: string };
      const body = (msg.HTML ?? msg.Text ?? '').replace(/&amp;/g, '&');
      const link = body.match(/https?:\/\/[^"'\s]+\/auth\/v1\/verify[^"'\s]*/)?.[0];
      if (link) return link;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`No verification email for ${email}`);
}

/** Sign up with the registration code (or an invite code) and open the emailed link. */
export async function signUpAndVerify(page: Page, a: { name: string; email: string; code?: string }): Promise<void> {
  await page.goto('signup');
  await page.getByLabel('Your name').fill(a.name);
  await page.getByLabel('Email address').fill(a.email);
  await page.locator('#signup-password').fill(PASSWORD);
  await page.getByLabel('Registration code or invite code').fill(a.code ?? REGISTRATION_CODE);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/verify/);
  await page.goto(await verificationLink(a.email));
  await expect(page).not.toHaveURL(/\/verify/, { timeout: 20_000 });
}

export async function createFamily(page: Page, name: string): Promise<void> {
  await expect(page).toHaveURL(/\/welcome/);
  await page.getByRole('button', { name: 'Create a family' }).click();
  await page.getByLabel('Family name').fill(name);
  await page.getByRole('button', { name: 'Create family' }).click();
  await expect(page.getByRole('heading', { name: 'Family chat' })).toBeVisible({ timeout: 20_000 });
}

/** Creates an invite in Family settings (DEC-30) and returns its 8-character code. */
export async function createInvite(page: Page): Promise<string> {
  await page.goto('family');
  await page.waitForLoadState('networkidle');
  const codes = page.locator('.font-mono');
  await page.getByRole('button', { name: 'Create invite' }).waitFor();
  const before = new Set((await codes.allTextContents()).map((c) => c.trim()));
  await page.getByRole('button', { name: 'Create invite' }).click();
  // Wait for the new code to appear, then return the one that was not there before.
  await expect(codes).toHaveCount(before.size + 1);
  const after = (await codes.allTextContents()).map((c) => c.trim());
  const created = after.find((c) => !before.has(c));
  expect(created).toMatch(/^[A-Z0-9]{8}$/);
  return created!;
}

/** Mum creates a family; Dad signs up with her invite and joins. Each has their own browser context. */
export async function twoMembers(browser: Browser): Promise<{ mum: Page; dad: Page; family: string }> {
  const family = `E2E family ${Date.now()}`;
  const mum = await (await browser.newContext()).newPage();
  await signUpAndVerify(mum, { name: 'Mum Tan', email: uniqueEmail('mum') });
  await createFamily(mum, family);
  const code = await createInvite(mum);

  const dad = await (await browser.newContext()).newPage();
  await signUpAndVerify(dad, { name: 'Dad Tan', email: uniqueEmail('dad'), code });
  await expect(dad).toHaveURL(new RegExp(`/join/${code}`));
  await dad.getByRole('button', { name: 'Join' }).click();
  await expect(dad.getByRole('heading', { name: 'Family chat' })).toBeVisible({ timeout: 20_000 });
  return { mum, dad, family };
}

/** Sends a chat message from the composer. */
export async function sendMessage(page: Page, text: string): Promise<void> {
  if (!/\/familyhub\/?$/.test(new URL(page.url()).pathname)) await page.goto('./');
  await page.getByRole('textbox', { name: 'Message' }).fill(text);
  await page.getByRole('textbox', { name: 'Message' }).press('Enter');
  await expect(page.getByRole('log', { name: 'Family chat' }).getByText(text)).toBeVisible();
}
