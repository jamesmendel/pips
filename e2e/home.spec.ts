import { expect, test, type Locator } from '@playwright/test';
import { choose, startGame, typeScore } from './helpers';

const YELLOW = 'rgb(243, 195, 49)';
const colour = (target: Locator) => target.evaluate((el) => getComputedStyle(el).backgroundColor);
const top = async (target: Locator) => (await target.boundingBox())!.y;

test('a finished game waits quietly below the new one', async ({ page }) => {
  await startGame(page);
  await typeScore(page, 'Ana', 4);
  await page.getByRole('button', { name: 'Scores' }).click();
  await page.getByRole('button', { name: 'End game' }).click();
  await page.waitForTimeout(450);
  await page.getByRole('button', { name: 'End it now' }).click();
  await page.goto('/');
  const start = page.getByRole('button', { name: 'Start game' });
  const scores = page.getByRole('button', { name: 'See the scores' });
  expect(await top(scores)).toBeGreaterThan(await top(start));
  expect(await colour(start)).toBe(YELLOW);
  expect(await colour(scores)).not.toBe(YELLOW);
  await scores.click();
  await expect(page.getByRole('heading', { name: 'Ana wins' })).toBeVisible();
});

test('a game still being played comes first', async ({ page }) => {
  await startGame(page);
  await page.goto('/');
  const resume = page.getByRole('button', { name: 'Resume game' });
  expect(await top(resume)).toBeLessThan(await top(page.getByRole('button', { name: 'Start game' })));
  expect(await colour(resume)).toBe(YELLOW);
});

test.describe('the points box is ready to type in', () => {
  test('from a player on the round screen', async ({ page }) => {
    await startGame(page);
    await choose(page, 'Ana', 'Type score');
    await expect(page.getByLabel('Points')).toBeFocused();
    await page.keyboard.type('37');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Round 1 of 13' })).toBeVisible();
    await expect(page.getByText('37', { exact: true })).toBeVisible();
  });

  test('from the camera screen', async ({ page }) => {
    await startGame(page);
    await page.getByRole('button', { name: "Scan Ana's tiles" }).click();
    await page.waitForTimeout(450);
    await page.getByRole('button', { name: 'Type score' }).click();
    await expect(page.getByLabel('Points')).toBeFocused();
  });

  test('when correcting a score, and typing replaces the old one', async ({ page }) => {
    await startGame(page);
    await typeScore(page, 'Ana', 37);
    await page.getByRole('button', { name: 'Scores' }).click();
    await page.getByRole('button', { name: 'Ana, round 1: 37' }).click();
    await expect(page.getByLabel('Points')).toBeFocused();
    await page.keyboard.type('5');
    await expect(page.getByRole('button', { name: 'Save 5', exact: true })).toBeVisible();
  });
});

test('Save stays clear of the phone keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 664 });
  await startGame(page);
  await choose(page, 'Ana', 'Type score');
  const save = (await page.getByRole('button', { name: 'Save', exact: true }).boundingBox())!;
  expect(save.y + save.height).toBeLessThanOrEqual(664 - 300); // A number pad is about 300 tall.
});
