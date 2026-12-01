// Renders the PWA icons from public/favicon.svg with Playwright's Chromium (Task 30).
//   node scripts/render-icons.mjs
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const svg = fs.readFileSync('public/favicon.svg', 'utf8');
const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
const browser = await chromium.launch();
const page = await browser.newPage();
// [file, size, padding]: maskable icons keep the logo inside the 80% safe zone.
for (const [name, size, pad] of [
  ['icon-192.png', 192, 0],
  ['icon-512.png', 512, 0],
  ['maskable-512.png', 512, 0.12],
  ['apple-touch-icon.png', 180, 0],
]) {
  await page.setViewportSize({ width: size, height: size });
  const inner = Math.round(size * (1 - 2 * pad));
  await page.setContent(
    `<body style="margin:0;background:#5BB8F5;display:grid;place-items:center;width:${size}px;height:${size}px">` +
      `<img src="${src}" width="${inner}" height="${inner}"></body>`,
  );
  await page.screenshot({ path: `public/icons/${name}` });
  console.log(`public/icons/${name}`);
}
await browser.close();
