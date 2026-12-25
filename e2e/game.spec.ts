import { expect, test } from '@playwright/test';
import { choose, startGame, typeScore } from './helpers';

test('plays 13 rounds to a winner', async ({ page }) => {
  await startGame(page);
  for (let round = 1; round <= 13; round++) {
    await expect(page.getByRole('heading', { name: `Round ${round} of 13` })).toBeVisible();
    await expect(page.getByRole('img', { name: `Engine: double ${13 - round}` })).toBeVisible();
    await choose(page, 'Ana', 'Empty hand');
    await typeScore(page, 'Ben', round);
    await page.getByRole('button', { name: round < 13 ? 'Next round' : 'Finish game' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Ana wins' })).toBeVisible();
  await expect(page.getByTestId('total-Ben')).toHaveText('91');
});

test('the next round waits for every score', async ({ page }) => {
  await startGame(page);
  const next = page.getByRole('button', { name: 'Next round' });
  await expect(next).toBeDisabled();
  await choose(page, 'Ana', 'Empty hand');
  await expect(next).toBeDisabled();
  await typeScore(page, 'Ben', 12);
  await expect(next).toBeEnabled();
});

test('survives a reload', async ({ page }) => {
  await startGame(page);
  for (const points of [10, 20]) {
    await choose(page, 'Ana', 'Empty hand');
    await typeScore(page, 'Ben', points);
    await page.getByRole('button', { name: 'Next round' }).click();
  }
  await page.reload();
  await page.getByRole('button', { name: 'Resume game' }).click();
  await expect(page.getByRole('heading', { name: 'Round 3 of 13' })).toBeVisible();
  await page.getByRole('button', { name: 'Scores' }).click();
  await expect(page.getByTestId('total-Ben')).toHaveText('30');
});

test('only replaces a game in progress after asking', async ({ page }) => {
  await startGame(page);
  await typeScore(page, 'Ana', 7);
  await page.reload();
  await page.getByLabel('Player 1', { exact: true }).fill('Cy');
  await page.getByLabel('Player 2', { exact: true }).fill('Dee');
  await page.getByRole('button', { name: 'Start game' }).click();
  await page.getByRole('button', { name: 'Keep the old game' }).click();
  await page.getByRole('button', { name: 'Resume game' }).click();
  await expect(page.getByText('Ana', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByLabel('Player 1', { exact: true }).fill('Cy');
  await page.getByLabel('Player 2', { exact: true }).fill('Dee');
  await page.getByRole('button', { name: 'Start game' }).click();
  await page.getByRole('button', { name: 'Replace it' }).click();
  await expect(page.getByText('Cy', { exact: true })).toBeVisible();
});

test('explains names it cannot accept', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Player 1', { exact: true }).fill('Ana');
  await page.getByLabel('Player 2', { exact: true }).fill('ana');
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.getByRole('alert')).toHaveText('Each player needs a different name.');
});

test('allows two to eight players', async ({ page }) => {
  await startGame(page, ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
  await page.goto('/');
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Add player' }).click();
  await expect(page.getByRole('button', { name: 'Add player' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Remove player 8' }).click();
  await expect(page.getByRole('button', { name: 'Add player' })).toBeVisible();
});

test('an old score can be changed from the scoreboard', async ({ page }) => {
  await startGame(page);
  await typeScore(page, 'Ana', 40);
  await typeScore(page, 'Ben', 5);
  await page.getByRole('button', { name: 'Next round' }).click();
  await page.getByRole('button', { name: 'Scores' }).click();
  await page.getByRole('button', { name: 'Ana, round 1: 40' }).click();
  await page.getByLabel('Points').fill('4');
  await page.getByRole('button', { name: 'Save 4', exact: true }).click();
  await expect(page.getByTestId('total-Ana')).toHaveText('4');
});

test('can end early, and ties share the win', async ({ page }) => {
  await startGame(page);
  await typeScore(page, 'Ana', 9);
  await typeScore(page, 'Ben', 9);
  await page.getByRole('button', { name: 'Scores' }).click();
  await page.getByRole('button', { name: 'End game' }).click();
  await page.waitForTimeout(450); // The answer appears under the same finger, where a faster tap is ignored.
  await page.getByRole('button', { name: 'End it now' }).click();
  await expect(page.getByRole('heading', { name: 'Ana and Ben tie' })).toBeVisible();
});

test('the phone back button returns to the round', async ({ page }) => {
  await startGame(page);
  await choose(page, 'Ana', 'Type score');
  await expect(page.getByLabel('Points')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Round 1 of 13' })).toBeVisible();
});

test('says so when a saved game cannot be read', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pipcounter.game', '{broken'));
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('saved game could not be read');
  await expect(page.getByRole('button', { name: 'Start game' })).toBeVisible();
});

test('keeps going, with a warning, when nothing can be saved', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new Error('full');
    };
  });
  await startGame(page);
  await expect(page.getByRole('alert')).toContainText('will be lost if you close');
  await typeScore(page, 'Ana', 3);
  await expect(page.getByRole('button', { name: "Change Ana's score, 3" })).toBeVisible();
});

test('fits a 320 px screen without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await startGame(page, ['Bartholomew-Alexander', 'Wilhelmina', 'C', 'D', 'E', 'F', 'G', 'H']);
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(await fits()).toBe(true);
  await page.getByRole('button', { name: 'Scores' }).click();
  expect(await fits()).toBe(true);
});

test('shows one player\'s options at a time', async ({ page }) => {
  await startGame(page, ['Ana', 'Ben', 'Cy']);
  await expect(page.getByRole('button', { name: 'Type score' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Options for Ana' }).click();
  await expect(page.getByRole('button', { name: 'Type score' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Options for Cy' }).click();
  await expect(page.getByRole('group', { name: 'Options for Ana' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Type score' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Options for Cy' }).click();
  await expect(page.getByRole('button', { name: 'Type score' })).toHaveCount(0);
});

test('a player can sit out, stay out, and be brought back', async ({ page }) => {
  await startGame(page);
  await choose(page, 'Ana', 'Sitting out');
  await typeScore(page, 'Ben', 12);
  await page.getByRole('button', { name: 'Next round' }).click();
  const out = page.getByRole('button', { name: 'Change Ana, sitting out' });
  await out.click();
  await page.getByRole('button', { name: 'Bring back' }).click();
  await expect(page.getByRole('button', { name: "Scan Ana's tiles" })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next round' })).toBeDisabled();
});

test('an empty hand can be undone', async ({ page }) => {
  await startGame(page);
  await choose(page, 'Ana', 'Empty hand');
  await page.getByRole('button', { name: "Change Ana's score, 0" }).click();
  await page.getByRole('button', { name: 'Clear score' }).click();
  await expect(page.getByRole('button', { name: "Scan Ana's tiles" })).toBeVisible();
});

test('final scores explain missed rounds, and old ones can be marked', async ({ page }) => {
  await startGame(page, ['Ana', 'Ben', 'Cy']);
  await choose(page, 'Ana', 'Empty hand');
  await typeScore(page, 'Ben', 10);
  await typeScore(page, 'Cy', 21);
  await page.getByRole('button', { name: 'Scores' }).click();
  await page.getByRole('button', { name: 'Ana, round 1: 0' }).click();
  await page.getByRole('button', { name: 'Sat out this round' }).click();
  await expect(page.getByTestId('total-Ana')).toHaveText('16');
  await expect(page.getByText('16 added for 1 missed round')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ana, round 1: sat out, counted as 16' })).toBeVisible();
  await page.getByRole('button', { name: 'End game' }).click();
  await page.getByRole('button', { name: 'End it now' }).click();
  await expect(page.getByRole('heading', { name: 'Ben wins' })).toBeVisible();
});

test('a new player\'s name can be typed straight away', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Pips!');
  await page.getByRole('button', { name: 'Add player' }).click();
  await expect(page.getByLabel('Player 3', { exact: true })).toBeFocused();
  await page.keyboard.type('Cy');
  await expect(page.getByLabel('Player 3', { exact: true })).toHaveValue('Cy');
});
