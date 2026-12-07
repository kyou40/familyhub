import { expect, test } from '@playwright/test';
import { twoMembers } from './helpers';

/** The next whole minute on the Kuala Lumpur clock, as form values. */
function nextMinute(): { date: string; time: string } {
  const at = new Date(Math.ceil((Date.now() + 30_000) / 60_000) * 60_000 + 60_000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kuala_Lumpur',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}

test('TS-10: a shared reminder torn off by the other member shows Done by them, then Clear done removes it', async ({ browser }) => {
  test.setTimeout(240_000);
  const { mum, dad } = await twoMembers(browser);
  const when = nextMinute();

  await mum.goto('dashboard');
  await mum.getByRole('button', { name: 'Add reminder' }).click();
  await mum.getByLabel('Title').fill('Buy milk');
  await mum.getByLabel('Date').fill(when.date);
  await mum.getByLabel('Time').fill(when.time);
  await mum.getByLabel('For').selectOption({ label: 'Dad Tan' });
  await mum.getByLabel('Who can see it').selectOption('everyone');
  await mum.getByRole('button', { name: 'Save reminder' }).click();
  // No pop-up confirms it (DEC-25): the sheet closes and the reminder is listed under
  // Family, the filter for reminders that are for other members (DEC-49).
  await expect(mum.getByRole('dialog')).toHaveCount(0);
  await mum.getByRole('tab', { name: 'Family' }).click();
  const today = mum.getByRole('tabpanel');
  await expect(today.getByText('Buy milk')).toBeVisible();

  // The Scheduler (pg_cron, every minute) creates the occurrence; then Dad can tick it.
  await dad.goto('./');
  // The Home panel shows reminders as sticky notes; tearing off Dad's own due note records Done (DEC-25).
  const done = dad.getByRole('complementary').getByRole('button', { name: 'Done and tear off Buy milk' });
  await expect(async () => {
    await dad.reload();
    await expect(done).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 150_000, intervals: [10_000] });

  await mum.goto('dashboard');
  await mum.getByRole('tab', { name: 'Family' }).click();
  await expect(today.getByText('Buy milk')).toBeVisible();
  await done.click();
  // Swiped off, it leaves Mum's Today (DEC-49) and shows as done by Dad under Done.
  await expect(today.getByText('Buy milk')).toHaveCount(0, { timeout: 5000 });
  await mum.locator('details summary').click();
  await expect(mum.locator('details').getByText(/Done by Dad Tan/)).toBeVisible({ timeout: 5000 });

  await mum.getByRole('button', { name: 'Clear done' }).click();
  await mum.getByRole('dialog').getByRole('button', { name: 'Clear done' }).click();
  await expect(mum.getByText('Buy milk')).toHaveCount(0);
});
