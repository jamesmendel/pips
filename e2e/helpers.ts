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

export async function typeScore(page: Page, name: string, points: number) {
  await page.getByRole('button', { name: `Type a score for ${name}` }).click();
  await page.getByLabel('Points').fill(String(points));
  await page.getByRole('button', { name: `Save ${points}`, exact: true }).click();
}
