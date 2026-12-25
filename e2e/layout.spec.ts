import { expect, test, type Locator, type Page } from '@playwright/test';
import { choose, scanFor, startGame, typeScore } from './helpers';

const SIZES_SMALL = { width: 320, height: 568 };
const SIZES = { small: [320, 568], usual: [390, 664], sideways: [750, 340] } as const;

/** Whether the middle of the element is on screen with nothing painted over it. */
async function isReachable(target: Locator): Promise<boolean> {
  await expect(target).toBeVisible();
  return target.evaluate((el) => {
    const { left, top, width, height, bottom } = el.getBoundingClientRect();
    if (top < 0 || bottom > innerHeight) return false;
    return [0.2, 0.5, 0.8].every((x) => el.contains(document.elementFromPoint(left + width * x, top + height / 2)));
  });
}
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

for (const [size, [width, height]] of Object.entries(SIZES))
  test.describe(`${size} screen`, () => {
    test.beforeEach(({ page }) => page.setViewportSize({ width, height }));

    test('Save stays reachable wherever the hand is scrolled', async ({ page }) => {
      await startGame(page);
      await scanFor(page, 'Ana');
      const save = page.getByRole('button', { name: /^Save 42/ });
      await expect(save).toBeVisible();
      for (const y of [0, 40, 80, 120, 160, 200, 300]) {
        await page.evaluate((top) => scrollTo(0, top), y);
        expect(await isReachable(save), `scrolled ${y}`).toBe(true);
      }
      expect(await fits(page)).toBe(true);
    });

    test('a tile and its photo are in view together with the way to accept it', async ({ page }) => {
      await startGame(page);
      await scanFor(page, 'Ana', '#0000ff');
      await page.getByRole('button', { name: 'Tile 10 and 6, please check' }).click(); // It has three warnings.
      expect(await isReachable(page.getByRole('img', { name: 'This tile in the photo' }))).toBe(true);
      expect(await isReachable(page.getByRole('button', { name: 'Looks right' }))).toBe(true);
    });

    test('the camera button needs no scrolling', async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'only Chromium has a simulated camera');
      await startGame(page);
      await page.getByRole('button', { name: "Scan Ana's tiles" }).click();
      const shutter = page.getByRole('button', { name: 'Take photo' });
      await expect(shutter).toBeEnabled();
      expect(await isReachable(shutter)).toBe(true);
      const view = (await page.locator('.viewfinder').boundingBox())!;
      expect(view.height).toBeGreaterThan(150);
    });

    test('Next round is in reach once everyone has a score', async ({ page }) => {
      await startGame(page, ['Ana', 'Ben', 'Cy', 'Dee', 'Eve', 'Fay', 'Gus', 'Hal']);
      for (const name of ['Ana', 'Ben', 'Cy', 'Dee', 'Eve', 'Fay', 'Gus']) {
        await choose(page, name, 'Empty hand');
        await page.waitForTimeout(450); // The next name slides under the finger, where the double-tap guard is watching.
      }
      await typeScore(page, 'Hal', 5);
      await page.evaluate(() => scrollTo(0, 0));
      expect(await isReachable(page.getByRole('button', { name: 'Next round' }))).toBe(true);
    });
  });

test('says how many tiles were found, to compare with the table', async ({ page }) => {
  await startGame(page);
  await scanFor(page, 'Ana');
  await expect(page.getByText('3 tiles found')).toBeVisible();
});

test('an ordinary long name stays on one line on the smallest phones', async ({ page }) => {
  await page.setViewportSize(SIZES_SMALL);
  await startGame(page, ['Bartholomew', 'Ben']);
  const lines = await page.getByRole('button', { name: 'Options for Bartholomew' }).evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el.firstChild!);
    return range.getClientRects().length;
  });
  expect(lines).toBe(1);
});

test('ending the game shows the winner first', async ({ page }) => {
  await page.setViewportSize(SIZES_SMALL);
  await startGame(page, ['Ana', 'Ben', 'Cy', 'Dee', 'Eve']);
  await choose(page, 'Ana', 'Empty hand');
  await typeScore(page, 'Ben', 9);
  await page.getByRole('button', { name: 'Scores' }).click();
  await page.getByRole('button', { name: 'End game' }).click();
  await page.waitForTimeout(450);
  await page.getByRole('button', { name: 'End it now' }).click();
  await expect(page.getByRole('heading', { name: 'Ana wins' })).toBeInViewport();
});
