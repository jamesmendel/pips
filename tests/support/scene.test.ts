import { expect, test } from 'vitest';
import { GEOMETRY, layoutFor, type RgbaImage } from '../../src/reader/classic/geometry';
import { renderScene } from './render';
import { randomScene, tileTruth, type Scene } from './scene';

const VALUES = Array.from({ length: 13 }, (_, i) => i);
const at = (img: RgbaImage, x: number, y: number) => {
  const i = (Math.round(y) * img.width + Math.round(x)) * 4;
  return [...img.data.slice(i, i + 3)];
};

test('a layout has as many pips as its value', () => {
  for (const n of VALUES) expect(layoutFor(n)).toHaveLength(n);
});

test('pips never overlap and stay inside their half', () => {
  for (const n of VALUES) {
    const pips = layoutFor(n);
    pips.forEach((p, i) => {
      expect(Math.abs(p.u) + p.r).toBeLessThan(GEOMETRY.tileWidth / 2);
      expect(p.v - p.r).toBeGreaterThan(GEOMETRY.dividerThickness / 2);
      expect(p.v + p.r).toBeLessThan(GEOMETRY.tileLength / 2);
      for (const q of pips.slice(i + 1)) expect(Math.hypot(p.u - q.u, p.v - q.v)).toBeGreaterThan(p.r + q.r);
    });
  }
});

test('draws the first number above the divider and the second below it', async () => {
  const scene: Scene = { width: 600, height: 600, unit: 200, noise: 0, tiles: [{ tile: [6, 0], x: 300, y: 300, angle: 0 }] };
  const img = await renderScene(scene);
  const pip = layoutFor(6)[0];
  // The upper half is the lower half's layout turned by 180 degrees. Sample off-centre to miss the glint.
  const [r, g, b] = at(img, 300 - pip.u * 200, 300 - pip.v * 200 - 8);
  expect(r).toBeGreaterThan(180);
  expect(g).toBeGreaterThan(130);
  expect(b).toBeLessThan(90);
  expect(Math.min(...at(img, 300, 300 + 0.625 * 200))).toBeGreaterThan(210);
  expect(Math.max(...at(img, 300, 300))).toBeLessThan(60);
});

test('truth follows rotation: a quarter turn puts the first number on the right', () => {
  const [t] = tileTruth({ width: 600, height: 600, unit: 100, tiles: [{ tile: [1, 2], x: 300, y: 300, angle: 90 }] });
  expect(t.corners[0].x).toBeCloseTo(425);
  expect(t.corners[1].x).toBeCloseTo(425);
  expect(t.corners[2].x).toBeCloseTo(175);
});

test('random scenes repeat for a seed, use each tile once and keep tiles in frame', () => {
  const a = randomScene(7, 15);
  expect(randomScene(7, 15)).toEqual(a);
  expect(randomScene(8, 15)).not.toEqual(a);
  expect(new Set(a.tiles.map((t) => [...t.tile].sort().join())).size).toBe(15);
  for (const t of tileTruth(a))
    for (const c of t.corners) {
      expect(c.x).toBeGreaterThan(0);
      expect(c.x).toBeLessThan(a.width);
      expect(c.y).toBeGreaterThan(0);
      expect(c.y).toBeLessThan(a.height);
    }
});
