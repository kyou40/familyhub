import { expect, test, type Page } from '@playwright/test';
import { twoMembers } from './helpers';

// DEC-45: Chromium's fake microphone (a beep) and camera (a test pattern), allowed without a prompt.
test.use({
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
});

const tile = (page: Page, name: string) => page.getByTestId('space-tile').and(page.locator(`[data-name="${name}"]`));

async function join(page: Page) {
  await page.getByTestId('space-button').click();
  const panel = page.getByRole('dialog', { name: 'Family space' });
  await panel.getByRole('button', { name: 'Join' }).click();
  await expect(panel.getByText(/\(you\)$/)).toBeVisible();
}

test('DEC-45: two members meet in the family space, hear and see each other, and stay in across pages', async ({
  browser,
}) => {
  const { mum, dad } = await twoMembers(browser);

  // Joining fetches the network servers (STUN, and the TURN relay when one is set up).
  const ice = mum.waitForResponse((r) => r.url().includes('/functions/v1/space-ice'));
  await join(mum);
  expect((await ice).status()).toBe(200);
  expect(((await (await ice).json()) as { iceServers: unknown[] }).iceServers.length).toBeGreaterThan(0);
  await expect(dad.getByRole('button', { name: 'Family space, 1 person in it' })).toBeVisible({ timeout: 10_000 });
  await join(dad);

  // Both see both, connected, with the other's sound playing.
  for (const [page, other] of [
    [mum, 'Dad Tan'],
    [dad, 'Mum Tan'],
  ] as const) {
    await expect(page.getByTestId('space-tile')).toHaveCount(2);
    await expect(tile(page, other).getByText('Connecting…')).toHaveCount(0, { timeout: 15_000 });
    await expect
      .poll(() =>
        page.evaluate(() =>
          Array.from(document.querySelectorAll<HTMLAudioElement>('audio[data-space-audio]')).map(
            (a) => (a.srcObject as MediaStream | null)?.getAudioTracks()[0]?.readyState,
          ),
        ),
      )
      .toEqual(['live']);
  }

  // Each hears the other: the other's beep lights the speaking ring. (Both fake microphones play
  // the same beep, which echo cancellation can take for an echo, so the listener mutes first.)
  for (const [listener, speaker, name] of [
    [mum, dad, 'Dad Tan'],
    [dad, mum, 'Mum Tan'],
  ] as const) {
    await listener.getByRole('button', { name: 'Mute' }).click();
    await expect(tile(speaker, name === 'Dad Tan' ? 'Mum Tan' : 'Dad Tan').getByLabel('Muted')).toBeVisible({
      timeout: 10_000,
    });
    await expect(tile(listener, name)).toHaveAttribute('data-speaking', 'true', { timeout: 15_000 });
    await listener.getByRole('button', { name: 'Unmute' }).click();
  }

  // Mum turns her camera on: Dad sees her picture.
  await mum.getByRole('button', { name: 'Turn camera on' }).click();
  await expect(mum.getByRole('button', { name: 'Turn camera off' })).toBeVisible();
  const mumVideo = tile(dad, 'Mum Tan').locator('video');
  await expect(mumVideo).toBeVisible({ timeout: 10_000 });
  await expect.poll(() => mumVideo.evaluate((v: HTMLVideoElement) => v.videoWidth), { timeout: 15_000 }).toBeGreaterThan(0);

  // Dad closes the room and moves to another page: the call carries on.
  await dad.keyboard.press('Escape');
  await dad.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Calendar' }).click();
  await expect(dad).toHaveURL(/\/calendar/);
  const pill = dad.getByRole('region', { name: 'Family space' });
  await expect(pill.getByText('In family space · 2')).toBeVisible();
  await expect(mum.getByTestId('space-tile')).toHaveCount(2);
  expect(await dad.locator('audio[data-space-audio]').count()).toBe(1);

  // Mum mutes: Dad sees it.
  await mum.getByRole('button', { name: 'Mute' }).click();
  await pill.getByRole('button', { name: 'Open family space' }).click();
  await expect(tile(dad, 'Mum Tan').getByLabel('Muted')).toBeVisible({ timeout: 10_000 });

  // Dad leaves: Mum is alone again, and Dad's button shows one person in the space.
  await dad.getByRole('dialog', { name: 'Family space' }).getByRole('button', { name: 'Leave' }).click();
  await expect(mum.getByTestId('space-tile')).toHaveCount(1, { timeout: 10_000 });
  await expect(dad.getByRole('dialog', { name: 'Family space' }).getByRole('button', { name: 'Join' })).toBeVisible();
  await dad.keyboard.press('Escape');
  await expect(dad.getByRole('button', { name: 'Family space, 1 person in it' })).toBeVisible();
  expect(await dad.locator('audio[data-space-audio]').count()).toBe(0);
});
