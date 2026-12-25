import { chromium, expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { pointsFor } from '../src/game/rules';
import { randomScene, type Scene } from '../tests/support/scene';
import { startGame } from './helpers';
import { jpeg } from './photos';

/** The finished app with the real reader, as it would be hosted. */
const total = (scene: Scene) => pointsFor({ kind: 'tiles', tiles: scene.tiles.map((t) => t.tile) }, 0);

async function scanPhoto(page: Page, name: string, scene: Scene) {
  await page.getByRole('button', { name: `Scan ${name}'s tiles` }).click();
  await page.getByLabel('Choose photo').setInputFiles({ name: 'hand.jpg', mimeType: 'image/jpeg', buffer: await jpeg(scene) });
}
const save = (page: Page, scene: Scene) => page.getByRole('button', { name: `Save ${total(scene)}`, exact: true });

test('scans a chosen photo exactly, and sends nothing anywhere', async ({ page, baseURL }) => {
  const elsewhere: string[] = [];
  page.on('request', (r) => {
    if (!/^(blob|data):/.test(r.url()) && !r.url().startsWith(baseURL!)) elsewhere.push(r.url());
  });
  const scene = randomScene(41, 9, { surface: 'wood', blur: 1, tiltDegrees: 6 });
  await startGame(page);
  await scanPhoto(page, 'Ana', scene);
  await save(page, scene).click();
  await expect(page.getByRole('button', { name: `Change Ana's score, ${total(scene)}` })).toBeVisible();
  expect(elsewhere).toEqual([]);
});

test('a reload while checking keeps the game and drops the scan', async ({ page }) => {
  const [first, second] = [randomScene(42, 4), randomScene(43, 5)];
  await startGame(page);
  await scanPhoto(page, 'Ana', first);
  await save(page, first).click();
  await scanPhoto(page, 'Ben', second);
  await expect(save(page, second)).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Resume game' }).click();
  await expect(page.getByRole('button', { name: `Change Ana's score, ${total(first)}` })).toBeVisible();
  await expect(page.getByRole('button', { name: "Scan Ben's tiles" })).toBeVisible();
});

test('works offline after the first visit', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  const scene = randomScene(44, 6);
  await startGame(page);
  await scanPhoto(page, 'Ana', scene);
  await expect(save(page, scene)).toBeVisible();
});

test('scans through the live camera', async ({ browserName, baseURL }, info) => {
  test.skip(browserName !== 'chromium', 'only Chromium has a simulated camera');
  const scene = randomScene(45, 8, { width: 1920, height: 1440, surface: 'wood' });
  const feed = info.outputPath('table.mjpeg');
  writeFileSync(feed, await jpeg(scene));
  const browser = await chromium.launch({
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${feed}`],
  });
  try {
    const page = await browser.newPage({ baseURL, permissions: ['camera'] });
    await startGame(page);
    await page.getByRole('button', { name: "Scan Ana's tiles" }).click();
    await page.getByRole('button', { name: 'Take photo' }).click();
    await save(page, scene).click();
    await expect(page.getByRole('button', { name: `Change Ana's score, ${total(scene)}` })).toBeVisible();
  } finally {
    await browser.close();
  }
});
