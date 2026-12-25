import { expect, test, type Page } from '@playwright/test';
import { scanFor, startGame } from './helpers';

/** Two quick taps at one spot, as an impatient finger makes them. */
async function doubleTap(page: Page, x: number, y: number) {
  await page.mouse.click(x, y);
  await page.waitForTimeout(150);
  await page.mouse.click(x, y);
}

for (const players of [2, 4, 5, 6])
  for (const across of [0.15, 0.5, 0.9])
    test(`a double tap on Save touches nobody else: ${players} players, ${across} across`, async ({ page }) => {
      await startGame(page, ['Ana', 'Ben', 'Cy', 'Dee', 'Eve', 'Fay'].slice(0, players));
      await scanFor(page, 'Ana');
      const box = (await page.getByRole('button', { name: /^Save 42/ }).boundingBox())!;
      await doubleTap(page, box.x + box.width * across, box.y + box.height / 2);
      await page.waitForTimeout(400);
      await expect(page.getByRole('heading', { name: 'Round 1 of 13' })).toBeVisible();
      await expect(page.getByRole('button', { name: "Change Ana's score, 42" })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Scan .* tiles$/ })).toHaveCount(players - 1);
    });

test('a double tap on a tile opens it without changing a number', async ({ page }) => {
  await startGame(page);
  await scanFor(page, 'Ana');
  const tile = page.getByRole('button', { name: 'Tile 7 and 4' });
  await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const box = (await tile.boundingBox())!;
  await doubleTap(page, box.x + box.width / 2, box.y + 10);
  await expect(page.getByRole('button', { name: 'Looks right' })).toBeVisible();
});
