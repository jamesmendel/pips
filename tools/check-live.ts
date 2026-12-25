/**
 * Tries the published app in Chrome's and Safari's engines: scans a drawn hand,
 * then does it again with no connection.
 *
 *   npm run check:live [-- <address>]
 */
import { chromium, devices, webkit, type Page } from '@playwright/test';
import { photograph } from '../e2e/camera';
import { jpeg } from '../e2e/photos';
import { pointsFor } from '../src/game/rules';
import { randomScene } from '../tests/support/scene';

const address = process.argv[2] ?? 'https://jamesmendel.com/pips/';
const scene = randomScene(45, 8, { surface: 'wood' });
const expected = pointsFor({ kind: 'tiles', tiles: scene.tiles.map((t) => t.tile) }, 0);
const photo = await jpeg(scene);

async function scan(page: Page, player: string) {
  await photograph(page, player, photo, 'image/jpeg');
  const save = page.getByRole('button', { name: /^Save \d/ });
  await save.waitFor({ timeout: 60_000 });
  const label = await save.textContent();
  if (label !== `Save ${expected}`) throw new Error(`Expected "Save ${expected}", got "${label}".`);
  await save.click();
}

console.log(`Checking ${address}`);
let failed = false;
for (const [name, engine, device] of [
  ['Chrome', chromium, devices['Pixel 7']],
  ['Safari', webkit, devices['iPhone 15']],
] as const) {
  const browser = await engine.launch();
  try {
    const context = await browser.newContext(device);
    const page = await context.newPage();
    // tsx wraps named functions in this helper, which the page doesn't have.
    await page.addInitScript('globalThis.__name = (f) => f');
    await page.goto(address);
    await page.getByLabel('Player 1', { exact: true }).fill('Ana');
    await page.getByLabel('Player 2', { exact: true }).fill('Ben');
    await page.getByRole('button', { name: 'Start game' }).click();
    await scan(page, 'Ana');
    await page.evaluate(async () => void (await navigator.serviceWorker.ready));
    await context.setOffline(true);
    await page.reload();
    await page.getByRole('button', { name: 'Resume game' }).click();
    await scan(page, 'Ben');
    console.log(`  ${name}: scanning works, online and offline`);
  } catch (error) {
    failed = true;
    console.log(`  ${name}: FAILED. ${(error as Error).message}`);
  } finally {
    await browser.close();
  }
}
process.exit(failed ? 1 : 0);
