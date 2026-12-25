import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { scanFor, startGame } from './helpers';

const save = (page: Page, label: string) => page.getByRole('button', { name: label, exact: true });
const tile = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('shows the tally, and saves nothing until told to', async ({ page }) => {
  await startGame(page);
  await scanFor(page, 'Ana');
  await expect(page.getByRole('heading', { name: "Ana's tiles, round 1" })).toBeVisible();
  await expect(tile(page, 'Tile 7 and 4')).toBeVisible();
  await expect(tile(page, 'Tile 10 and 6, please check')).toBeVisible();
  await expect(save(page, 'Save 42 (1 unchecked)')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('button', { name: "Scan Ana's tiles" })).toBeVisible();
  await page.waitForTimeout(450); // A person takes a moment; a faster tap here counts as a double tap.
  await scanFor(page, 'Ana');
  await save(page, 'Save 42 (1 unchecked)').click();
  await expect(page.getByRole('button', { name: "Change Ana's score, 42" })).toBeVisible();
});

test('correcting a doubtful tile', async ({ page }) => {
  await startGame(page);
  await scanFor(page, 'Ana');
  await tile(page, 'Tile 10 and 6, please check').click();
  await expect(page.getByText('The number of pips is unclear.')).toBeVisible();
  await page.getByRole('group', { name: 'First number' }).getByRole('button', { name: '9', exact: true }).click();
  await page.getByRole('button', { name: 'Save tile' }).click();
  await expect(save(page, 'Save 41')).toBeVisible();
});

test('accepting a doubtful tile', async ({ page }) => {
  await startGame(page);
  await scanFor(page, 'Ana');
  await tile(page, 'Tile 10 and 6, please check').click();
  await page.getByRole('button', { name: 'Looks right' }).click();
  await expect(save(page, 'Save 42')).toBeVisible();
});

test('removing and adding tiles', async ({ page }) => {
  await startGame(page);
  await scanFor(page, 'Ana');
  await tile(page, 'Tile 12 and 3').click();
  await page.getByRole('button', { name: 'Remove tile' }).click();
  await expect(save(page, 'Save 27 (1 unchecked)')).toBeVisible();
  await page.getByRole('button', { name: 'Add tile' }).click();
  await page.getByRole('group', { name: 'First number' }).getByRole('button', { name: '5', exact: true }).click();
  await page.getByRole('group', { name: 'Second number' }).getByRole('button', { name: '1', exact: true }).click();
  await page.getByRole('button', { name: 'Add 5 and 1' }).click();
  await expect(save(page, 'Save 33 (1 unchecked)')).toBeVisible();
});

test('warns about a tile another player already has', async ({ page }) => {
  await startGame(page);
  await scanFor(page, 'Ana');
  await save(page, 'Save 42 (1 unchecked)').click();
  await scanFor(page, 'Ben');
  await expect(page.getByText("7 and 4 is already in Ana's hand this round.")).toBeVisible();
  await save(page, 'Save 42 (1 unchecked)').click();
  await expect(page.getByRole('button', { name: "Change Ben's score, 42" })).toBeVisible();
});

test('a double tap on Save records one score and stays in the round', async ({ page }) => {
  await startGame(page);
  await scanFor(page, 'Ana');
  await save(page, 'Save 42 (1 unchecked)').dblclick();
  await page.waitForTimeout(300);
  await expect(page.getByRole('heading', { name: 'Round 1 of 13' })).toBeVisible();
  await expect(page.getByRole('button', { name: "Scan Ben's tiles" })).toBeVisible();
});

test('saved tiles can be reopened without the photo', async ({ page }) => {
  await startGame(page);
  await scanFor(page, 'Ana');
  await save(page, 'Save 42 (1 unchecked)').click();
  await page.getByRole('button', { name: 'Scores' }).click();
  await page.getByRole('button', { name: 'Ana, round 1: 42' }).click();
  await expect(page.getByTestId('photo')).toHaveCount(0);
  await tile(page, 'Tile 7 and 4').click();
  await page.getByRole('button', { name: 'Remove tile' }).click();
  await save(page, 'Save 31').click();
  await expect(page.getByTestId('total-Ana')).toHaveText('31');
});

test('finding no tiles offers ways forward', async ({ page }) => {
  await startGame(page);
  await scanFor(page, 'Ana', '#ffffff');
  await expect(page.getByText('No tiles found')).toBeVisible();
  for (const name of ['Retake', 'Add tile', 'Type score']) await expect(page.getByRole('button', { name })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Save/ })).toHaveCount(0);
});

test('a broken reader still leaves typing', async ({ page }) => {
  await startGame(page);
  await scanFor(page, 'Ana', '#ff0000');
  await expect(page.getByRole('alert')).toContainText('could not be read');
  await page.getByRole('button', { name: 'Type score' }).click();
  await page.getByLabel('Points').fill('8');
  await save(page, 'Save 8').click();
  await expect(page.getByRole('button', { name: "Change Ana's score, 8" })).toBeVisible();
});

test('a file that is not a photo is explained', async ({ page }) => {
  await startGame(page);
  await page.getByRole('button', { name: "Scan Ana's tiles" }).click();
  await page.getByLabel('Choose photo').setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('nope') });
  await expect(page.getByRole('alert')).toContainText('could not be opened');
});

test('a slow camera refusal does not hide what went wrong with the photo', async ({ page }) => {
  await page.addInitScript(() => {
    const refuse = () =>
      new Promise((_, reject) => setTimeout(() => reject(new DOMException('no', 'NotAllowedError')), 1500));
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: refuse }, configurable: true });
  });
  await startGame(page);
  await page.getByRole('button', { name: "Scan Ana's tiles" }).click();
  await page.getByLabel('Choose photo').setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('nope') });
  await expect(page.getByRole('alert')).toContainText('could not be opened');
  await expect(page.getByRole('button', { name: 'Take photo' })).toHaveCount(0); // the refusal has arrived
  await expect(page.getByRole('alert')).toContainText('could not be opened');
});

test('a refused camera still leaves photos and typing', async ({ page }) => {
  await page.addInitScript(() => {
    const refuse = () => Promise.reject(new DOMException('no', 'NotAllowedError'));
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: refuse }, configurable: true });
  });
  await startGame(page);
  await page.getByRole('button', { name: "Scan Ana's tiles" }).click();
  await expect(page.getByRole('alert')).toContainText('camera');
  await expect(page.getByText('Choose photo')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Type score' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Take photo' })).toHaveCount(0);
});

test.describe('live camera', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium has a simulated camera');

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { tracks: MediaStreamTrack[] };
      w.tracks = [];
      const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (c) => {
        const stream = await original(c);
        w.tracks.push(...stream.getTracks());
        return stream;
      };
    });
  });
  const live = (page: Page) =>
    page.evaluate(() => (window as unknown as { tracks: MediaStreamTrack[] }).tracks.filter((t) => t.readyState === 'live').length);

  test('a double tap on the shutter makes one scan', async ({ page }) => {
    await startGame(page);
    await page.getByRole('button', { name: "Scan Ana's tiles" }).click();
    await page.getByRole('button', { name: 'Take photo' }).dblclick();
    await expect(save(page, 'Save 42 (1 unchecked)')).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Round 1 of 13' })).toBeVisible();
  });

  test('the camera stops when leaving the screen', async ({ page }) => {
    await startGame(page);
    await page.getByRole('button', { name: "Scan Ana's tiles" }).click();
    await expect(page.getByRole('button', { name: 'Take photo' })).toBeEnabled();
    expect(await live(page)).toBe(1);
    await page.goBack();
    await expect.poll(() => live(page)).toBe(0);
  });

  test('the camera rests while the page is hidden', async ({ page }) => {
    await startGame(page);
    await page.getByRole('button', { name: "Scan Ana's tiles" }).click();
    await expect(page.getByRole('button', { name: 'Take photo' })).toBeEnabled();
    const show = (state: string) =>
      page.evaluate((s) => {
        Object.defineProperty(document, 'visibilityState', { value: s, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      }, state);
    await show('hidden');
    await expect.poll(() => live(page)).toBe(0);
    await show('visible');
    await expect.poll(() => live(page)).toBe(1);
    await expect(page.getByRole('button', { name: 'Take photo' })).toBeEnabled();
  });
});

/** Share of a small square, centred at a fraction of the element, that is not the table's brown. */
async function covered(shot: Buffer, fx: number, fy: number): Promise<number> {
  const { data, info } = await sharp(shot).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const [cx, cy, r] = [Math.round(fx * info.width), Math.round(fy * info.height), 6];
  let other = 0;
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++) {
      const i = (y * info.width + x) * 3;
      if (Math.abs(data[i] - 0x7a) + Math.abs(data[i + 1] - 0x52) + Math.abs(data[i + 2] - 0x30) > 60) other++;
    }
  return other / (2 * r + 1) ** 2;
}

test('each tile is visibly labelled on the photo', async ({ page }) => {
  await startGame(page);
  await scanFor(page, 'Ana');
  const canvas = page.getByTestId('photo').locator('canvas');
  await expect(canvas).toBeVisible();
  await expect(async () => {
    const shot = await canvas.screenshot();
    // Centres of the scripted reader's three tiles, then bare table.
    for (const x of [0.18, 0.48, 0.78]) expect(await covered(shot, x, 0.25)).toBeGreaterThan(0.8);
    expect(await covered(shot, 0.5, 0.7)).toBe(0);
  }).toPass({ timeout: 5000 });
});

test('tapping a tile on the photo opens it with a close-up', async ({ page }) => {
  await startGame(page);
  await scanFor(page, 'Ana');
  const canvas = page.getByTestId('photo').locator('canvas');
  const box = (await canvas.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.78, box.y + box.height * 0.12);
  await expect(page.getByRole('dialog', { name: 'Check tile' })).toBeVisible();
  await expect(page.getByText('The number of pips is unclear.')).toBeVisible();
  const closeup = await page.getByRole('img', { name: 'This tile in the photo' }).screenshot();
  expect(await covered(closeup, 0.5, 0.5)).toBe(0); // all table, drawn from the right place
});

test.describe('several doubtful tiles', () => {
  // The scripted reader marks one tile; on blue it marks all three.
  test.beforeEach(async ({ page }) => {
    await startGame(page);
    await scanFor(page, 'Ana', '#0000ff');
  });
  const dialog = (page: Page) => page.getByRole('dialog', { name: 'Check tile' });
  const step = (page: Page, name: string) => dialog(page).getByRole('button', { name, exact: true });
  const beat = (page: Page) => page.waitForTimeout(450); // Longer than a double tap.

  test('accepting one brings up the next, and the last one closes', async ({ page }) => {
    await page.getByRole('button', { name: 'Check 3 marked tiles' }).click();
    await expect(step(page, 'Looks right')).toBeFocused();
    for (const n of [1, 2, 3]) {
      await expect(dialog(page).getByText(`${n} of 3 to check`)).toBeVisible();
      await beat(page);
      await step(page, 'Looks right').click();
    }
    await expect(dialog(page)).toHaveCount(0);
    await expect(save(page, 'Save 42')).toBeVisible();
  });

  test('arrows move both ways and keep a correction', async ({ page }) => {
    await page.getByRole('button', { name: 'Check 3 marked tiles' }).click();
    await expect(step(page, 'Previous tile')).toBeDisabled();
    await dialog(page).getByRole('group', { name: 'First number' }).getByRole('button', { name: '8', exact: true }).click();
    await step(page, 'Next tile').click();
    await expect(dialog(page).getByText('2 of 3 to check')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(dialog(page).getByText('3 of 3 to check')).toBeVisible();
    await expect(step(page, 'Next tile')).toBeDisabled();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(dialog(page).getByText('1 of 3 to check')).toBeVisible();
    await step(page, 'Close').click();
    await expect(save(page, 'Save 43 (2 unchecked)')).toBeVisible();
  });

  test('skipped tiles come round again', async ({ page }) => {
    await page.getByRole('button', { name: 'Check 3 marked tiles' }).click();
    await step(page, 'Next tile').click();
    await step(page, 'Looks right').click();
    await expect(dialog(page).getByText('3 of 3 to check')).toBeVisible();
    await beat(page);
    await step(page, 'Looks right').click();
    await expect(dialog(page).getByText('1 of 3 to check')).toBeVisible();
  });

  test('removing one moves on', async ({ page }) => {
    await page.getByRole('button', { name: 'Check 3 marked tiles' }).click();
    await step(page, 'Remove tile').click();
    await expect(dialog(page).getByText('1 of 2 to check')).toBeVisible();
  });
});

test('arrows from an ordinary tile go through the whole hand', async ({ page }) => {
  await startGame(page);
  await scanFor(page, 'Ana');
  await tile(page, 'Tile 7 and 4').click();
  await expect(page.getByText('Tile 1 of 3')).toBeVisible();
  await page.getByRole('button', { name: 'Next tile' }).click();
  await expect(page.getByText('Tile 2 of 3')).toBeVisible();
});
