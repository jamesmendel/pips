import { expect, type Page } from '@playwright/test';

export async function startGame(page: Page, names = ['Ana', 'Ben']) {
  await page.goto('/');
  for (let i = 0; i < names.length; i++) {
    if (i >= 2) await page.getByRole('button', { name: 'Add player' }).click();
    await page.getByLabel(`Player ${i + 1}`, { exact: true }).fill(names[i]);
  }
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.getByRole('heading', { name: 'Round 1 of 13' })).toBeVisible();
}

/** Opens a player's row and picks one of the ways to score. */
export async function choose(page: Page, name: string, option: string) {
  await page.getByRole('button', { name: `Options for ${name}` }).click();
  await page.getByRole('group', { name: `Options for ${name}` }).getByRole('button', { name: option }).click();
}

export async function typeScore(page: Page, name: string, points: number) {
  await choose(page, name, 'Type score');
  await page.getByLabel('Points').fill(String(points));
  await page.getByRole('button', { name: `Save ${points}`, exact: true }).click();
}

/** The scripted reader sees three tiles in brown, marks all of them in blue, finds none in white, and breaks on red. */
export async function photo(page: Page, colour = '#7a5230') {
  const data = await page.evaluate((fill) => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [900, 1200];
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, 900, 1200);
    return canvas.toDataURL('image/png').split(',')[1];
  }, colour);
  return { name: 'hand.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
}

export async function scanFor(page: Page, name: string, colour?: string) {
  await page.getByRole('button', { name: `Scan ${name}'s tiles` }).click();
  await page.getByLabel('Choose photo').setInputFiles(await photo(page, colour));
}
