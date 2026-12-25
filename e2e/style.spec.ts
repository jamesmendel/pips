import { expect, test, type Locator, type Page } from '@playwright/test';
import { choose, scanFor, startGame, typeScore } from './helpers';

const YELLOW = 'rgb(243, 195, 49)';
const style = (target: Locator, name: string) =>
  target.evaluate((el, n) => getComputedStyle(el).getPropertyValue(n), name);
const scan = (page: Page, name: string) => page.getByRole('button', { name: `Scan ${name}'s tiles` });

/** WCAG contrast between two "rgb(r, g, b)" colours. */
function contrast(a: string, b: string): number {
  const light = (rgb: string) => {
    const [r, g, bl] = rgb.match(/\d+/g)!.map((v) => {
      const c = Number(v) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('yellow marks whose turn it is to be scanned', async ({ page }) => {
  await startGame(page, ['Ana', 'Ben', 'Cy']);
  const yellow = async () => {
    const found = [];
    for (const name of ['Ana', 'Ben', 'Cy'])
      if ((await scan(page, name).count()) && (await style(scan(page, name), 'background-color')) === YELLOW) found.push(name);
    return found;
  };
  expect(await yellow()).toEqual(['Ana']);
  await choose(page, 'Ana', 'Empty hand');
  await expect.poll(yellow).toEqual(['Ben']);
  await typeScore(page, 'Cy', 4);
  await expect.poll(yellow).toEqual(['Ben']);
});

test('boxes to type in are easy to make out', async ({ page }) => {
  await page.goto('/');
  const box = page.getByLabel('Player 1', { exact: true });
  expect(contrast(await style(box, 'border-top-color'), await style(box, 'background-color'))).toBeGreaterThanOrEqual(3);
});

test('buttons answer a press, but keep still for people who prefer less motion', async ({ page }) => {
  await startGame(page);
  const button = page.getByRole('button', { name: 'Scores' });
  const pressed = async () => {
    const box = (await button.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(250);
    const transform = await style(button, 'transform');
    await page.mouse.move(0, 0);
    await page.mouse.up();
    return transform;
  };
  expect(await pressed()).not.toBe('none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await pressed()).toBe('none');
});

test('every screen keeps to a few sizes, two weights, three corners and drawn icons', async ({ page }) => {
  const [sizes, weights, corners, glyphs] = [new Set<string>(), new Set<string>(), new Set<string>(), new Set<string>()];
  const collect = async () => {
    const seen = await page.evaluate(() => {
      const out = { sizes: [] as string[], weights: [] as string[], corners: [] as string[], glyphs: [] as string[] };
      for (const el of document.querySelectorAll<HTMLElement>('body *')) {
        if (!el.getClientRects().length || el.closest('svg')) continue;
        const css = getComputedStyle(el);
        if (parseFloat(css.borderTopLeftRadius) > 0 && el.tagName !== 'INPUT') out.corners.push(css.borderTopLeftRadius);
        const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
        if (!text) continue;
        out.sizes.push(css.fontSize);
        out.weights.push(css.fontWeight);
        out.glyphs.push(...(text.match(/[×‹›]|^!/g) ?? []));
      }
      return out;
    });
    seen.sizes.forEach((v) => sizes.add(v));
    seen.weights.forEach((v) => weights.add(v));
    seen.corners.forEach((v) => corners.add(v));
    seen.glyphs.forEach((v) => glyphs.add(v));
  };
  await page.goto('/');
  await page.getByRole('button', { name: 'Add player' }).click();
  await collect();
  await startGame(page);
  await choose(page, 'Ana', 'Empty hand');
  await page.getByRole('button', { name: 'Options for Ben' }).click();
  await collect();
  await scanFor(page, 'Ben', '#0000ff');
  await page.getByRole('button', { name: 'Check 3 marked tiles' }).click();
  await collect();
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: /^Save 42/ }).click();
  await page.getByRole('button', { name: 'Scores' }).click();
  await expect(page.getByRole('heading', { name: 'Round by round' })).toBeVisible();
  await collect();
  await page.getByRole('button', { name: 'Ana, round 1: 0' }).click();
  await expect(page.getByLabel('Points')).toBeVisible();
  await collect();
  expect([...glyphs]).toEqual([]);
  expect([...weights].sort()).toEqual(['400', '600']);
  expect(sizes.size, [...sizes].join()).toBeLessThanOrEqual(6);
  expect([...corners].sort()).toEqual(['12px', '16px', '8px']);
});

test('nothing is sized by the part of the screen that changes as the browser bar hides', async ({ page }) => {
  await page.goto('/');
  const css = await page.evaluate(() => [...document.styleSheets].flatMap((s) => [...s.cssRules]).map((r) => r.cssText).join('\n'));
  expect(css).toContain('svh');
  expect(css.match(/[\d.]+(dvh|vh)\b/g) ?? []).toEqual([]);
});
