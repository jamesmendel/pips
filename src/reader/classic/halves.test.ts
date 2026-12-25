import { expect, test } from 'vitest';
import { renderScene } from '../../../tests/support/render';
import { type Scene } from '../../../tests/support/scene';
import { toLab } from './colour';
import type { Divider } from './dividers';
import type { RgbaImage } from './geometry';
import { readHalf, straightenHalf } from './halves';
import { fitPlane, predictTile } from './plane';

const VALUES = Array.from({ length: 13 }, (_, i) => i);
const BAR = toLab(11, 11, 13);

/** The straightened second half of a tile, seen at an angle. */
async function patch(value: number, options: Partial<Scene> = {}, shift = 0): Promise<RgbaImage> {
  const scene: Scene = {
    width: 500, height: 500, unit: 100, tiles: [{ tile: [0, value], x: 250, y: 250, angle: 20 }], ...options,
  };
  const divider: Divider = {
    centre: { x: 250 + shift * 100, y: 250 - shift * 100 }, angle: (20 * Math.PI) / 180, length: 100, thickness: 8,
    lab: BAR, face: [95, 0, 0], fill: 1,
  };
  return straightenHalf(await renderScene(scene), predictTile(divider, fitPlane([divider], 500, 500)), 1);
}

/** Paints a rectangle in divider units, u from the centre line and v from the divider. */
function paint(img: RgbaImage, u0: number, u1: number, v0: number, v1: number, colour: number[]): RgbaImage {
  const data = new Uint8ClampedArray(img.data);
  for (let y = Math.round(v0 * 100); y < v1 * 100; y++)
    for (let x = Math.round((u0 + 0.625) * 100); x < (u1 + 0.625) * 100; x++)
      data.set([...colour, 255], (y * img.width + x) * 4);
  return { ...img, data };
}

test('a straightened half is 125 pixels square', async () => {
  const p = await patch(5);
  expect([p.width, p.height]).toEqual([125, 125]);
});

for (const blur of [0, 1.5])
  test(`reads 0-12 without flags at blur ${blur}`, async () => {
    for (const value of VALUES) {
      const { reading } = readHalf(await patch(value, { blur }), BAR);
      expect(reading).toEqual({ value, reasons: [] });
    }
  });

test('reads 0-12 in dim yellow light', async () => {
  for (const value of VALUES) {
    const { reading } = readHalf(await patch(value, { warmth: 0.5, lightFalloff: 0.7 }), toLab(7, 6, 5));
    expect(reading).toEqual({ value, reasons: [] });
  }
});

test('accepts slight misplacement', async () => {
  for (const value of VALUES) {
    const { reading } = readHalf(await patch(value, {}, 0.035), BAR);
    expect(reading).toEqual({ value, reasons: [] });
  }
});

test('flags orange pips in a 12 layout', async () => {
  const { reading } = readHalf(await patch(12, { pipColours: { 12: '#f07a1c' } }), BAR);
  expect(reading).toEqual({ value: 12, reasons: ['colour-mismatch'] });
});

test('tells black from grey for 11 and 12', async () => {
  const black12 = readHalf(await patch(12, { pipColours: { 12: '#0a0a0c' } }), BAR);
  const grey11 = readHalf(await patch(11, { pipColours: { 11: '#70787a' } }), BAR);
  expect(black12.reading.reasons).toEqual(['colour-mismatch']);
  expect(grey11.reading.reasons).toEqual(['colour-mismatch']);
});

test('does not flag dark colours that are easily confused', async () => {
  const purple8 = readHalf(await patch(8, { pipColours: { 8: '#221a45' } }), BAR);
  const green9 = readHalf(await patch(9, { pipColours: { 9: '#10301c' } }), BAR);
  expect(purple8.reading).toEqual({ value: 8, reasons: [] });
  expect(green9.reading).toEqual({ value: 9, reasons: [] });
});

test('flags a covered corner', async () => {
  const covered = paint(await patch(4), 0.1, 0.62, 0.6, 1.24, [150, 100, 70]);
  const { reading, faceFraction } = readHalf(covered, BAR);
  expect(faceFraction).toBeLessThan(0.85);
  expect(reading.reasons).toContain('partly-hidden');
});

test('flags a 9 with a smeared centre pip', async () => {
  const smeared = paint(await patch(9), -0.14, 0.01, 0.48, 0.77, [241, 239, 232]);
  const { reading } = readHalf(smeared, BAR);
  expect([8, 9]).toContain(reading.value);
  expect(reading.reasons).toContain('unclear-count');
});

test('flags pips that fit no layout', async () => {
  let odd = await patch(0);
  for (const [u, v] of [[-0.2, 0.42], [0.18, 0.42], [-0.2, 0.86], [0.18, 0.86]])
    odd = paint(odd, u - 0.1, u + 0.1, v - 0.1, v + 0.1, [20, 20, 20]);
  expect(readHalf(odd, BAR).reading.reasons).toContain('unknown-layout');
});
