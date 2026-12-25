import { expect, test, type Page } from '@playwright/test';
import { choose, scanFor, startGame } from './helpers';

const half = (page: Page, which: 'First' | 'Second', n: number) =>
  page.getByRole('group', { name: `${which} number` }).getByRole('button', { name: String(n), exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function add(page: Page, a: number, b: number) {
  await half(page, 'First', a).click();
  await half(page, 'Second', b).click();
  await button(page, `Add ${a} and ${b}`).click();
}
const start = async (page: Page) => {
  await startGame(page);
  await choose(page, 'Ana', 'Add tiles');
};

test('a whole hand goes in without the camera or leaving the screen', async ({ page }) => {
  await start(page);
  await add(page, 7, 3);
  await add(page, 12, 12);
  await add(page, 0, 5);
  await expect(page.getByText('3 tiles, 39 points')).toBeVisible();
  await button(page, 'Done').click();
  await page.waitForTimeout(450);
  await button(page, 'Save 39').click();
  await expect(button(page, "Change Ana's score, 39")).toBeVisible();
});

test('nothing can be added until both halves are picked, and each tile starts fresh', async ({ page }) => {
  await start(page);
  await expect(button(page, 'Add')).toBeDisabled();
  await half(page, 'First', 0).click();
  await expect(button(page, 'Add')).toBeDisabled();
  await half(page, 'Second', 4).click();
  await button(page, 'Add 0 and 4').click();
  await expect(button(page, 'Add')).toBeDisabled();
  await expect(page.locator('.numbers [aria-pressed=true]')).toHaveCount(0);
});

test('Undo takes back tiles one at a time, but not the ones already there', async ({ page }) => {
  await startGame(page);
  await scanFor(page, 'Ana');
  await button(page, 'Add tiles').click();
  await add(page, 1, 1);
  await add(page, 2, 2);
  await button(page, 'Undo').click();
  await expect(page.getByText(/^4 tiles, /)).toBeVisible();
  await button(page, 'Undo').click();
  await expect(page.getByText(/^3 tiles, /)).toBeVisible();
  await expect(button(page, 'Undo')).toHaveCount(0);
});

test('a tile already in the hand is pointed out before it is added', async ({ page }) => {
  await start(page);
  await add(page, 7, 3);
  await half(page, 'First', 3).click();
  await half(page, 'Second', 7).click();
  await expect(page.getByText('3 and 7 is already in this hand.')).toBeVisible();
});

test('done with nothing added goes back to the round', async ({ page }) => {
  await start(page);
  await button(page, 'Done').click();
  await expect(page.getByRole('heading', { name: 'Round 1 of 13' })).toBeVisible();
});

test('the camera screen offers it too', async ({ page }) => {
  await startGame(page);
  await button(page, "Scan Ana's tiles").click();
  await page.waitForTimeout(450);
  await button(page, 'Add tiles').click();
  await add(page, 6, 6);
  await expect(page.getByText('1 tile, 12 points')).toBeVisible();
});

test('numbers or pips is remembered everywhere', async ({ page }) => {
  await start(page);
  await expect(half(page, 'First', 9).locator('circle')).toHaveCount(9);
  await button(page, 'Show numbers').click();
  await expect(half(page, 'First', 9)).toHaveText('9');
  await page.reload();
  await button(page, 'Resume game').click();
  await scanFor(page, 'Ben');
  await page.getByRole('button', { name: /^Tile / }).first().click();
  await expect(half(page, 'First', 9)).toHaveText('9');
  await button(page, 'Show pips').click();
  await expect(half(page, 'First', 9).locator('circle')).toHaveCount(9);
});

for (const [width, height] of [[320, 568], [375, 664], [667, 340]])
  test(`everything needed to add tiles fits at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await start(page);
    await add(page, 7, 3);
    for (const name of ['Undo', 'Show numbers', 'Add', 'Done']) await expect(button(page, name)).toBeInViewport({ ratio: 1 });
    await expect(half(page, 'First', 0)).toBeInViewport({ ratio: 1 });
    const [upper, lower] = await Promise.all([half(page, 'First', 12), half(page, 'Second', 0)].map((h) => h.boundingBox()));
    expect(upper!.y + upper!.height).toBeLessThan(lower!.y);
  });

test('typing a score can switch to adding tiles, clear of the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 664 });
  await startGame(page);
  await choose(page, 'Ana', 'Type score');
  const link = button(page, 'Add tiles instead');
  const box = (await link.boundingBox())!;
  expect(box.y + box.height).toBeLessThan(664 - 300);
  await page.waitForTimeout(450);
  await link.click();
  await add(page, 6, 6);
  await button(page, 'Done').click();
  await page.waitForTimeout(450);
  await button(page, 'Save 12').click();
  await expect(button(page, "Change Ana's score, 12")).toBeVisible();
});
