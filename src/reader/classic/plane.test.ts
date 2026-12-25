import { beforeAll, expect, test } from 'vitest';
import { renderScene } from '../../../tests/support/render';
import { randomScene, tileTruth, type Scene } from '../../../tests/support/scene';
import type { Point } from '../types';
import { loadCv, type CV } from './cv';
import { agreeOnDivider, findCandidates, type Divider } from './dividers';
import { GEOMETRY } from './geometry';
import { fitPlane, predictTile } from './plane';

let cv: CV;
beforeAll(async () => {
  ({ cv } = await loadCv());
});

const divider = (x: number, y: number, angle: number, length = 100): Divider => ({
  centre: { x, y }, angle: (angle * Math.PI) / 180, length, thickness: length / 12,
  lab: [5, 0, 0], face: [95, 0, 0], fill: 1,
});
const spread = Array.from({ length: 10 }, (_, i) =>
  divider(150 + (i % 5) * 320, i < 5 ? 200 : 1000, i * 37),
);
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

test('a flat photo stays flat', () => {
  const plane = fitPlane(spread, 1600, 1200);
  expect(plane.unit).toBeCloseTo(100, 0);
  const [a, b] = [{ x: 200, y: 200 }, { x: 1400, y: 1000 }];
  const [fa, fb] = [plane.toFlat(a), plane.toFlat(b)];
  expect(Math.abs(distance(fa, fb) - distance(a, b))).toBeLessThan(1);
});

test('toPhoto undoes toFlat', () => {
  const tilted = spread.map((d) => ({ ...d, length: 90 + d.centre.y / 50 }));
  const plane = fitPlane(tilted, 1600, 1200);
  for (const p of [{ x: 0, y: 0 }, { x: 1600, y: 1200 }, { x: 321, y: 777 }])
    expect(distance(plane.toPhoto(plane.toFlat(p)), p)).toBeLessThan(0.01);
});

test('three dividers use the median length and no correction', () => {
  const plane = fitPlane([divider(200, 200, 0, 90), divider(1400, 200, 40, 100), divider(700, 1000, 80, 120)], 1600, 1200);
  expect(plane.unit).toBe(100);
  expect(plane.toFlat({ x: 50, y: 60 })).toEqual({ x: 50, y: 60 });
});

test('corners run clockwise and corners 0-1 border the first half', () => {
  const plane = fitPlane([divider(500, 500, 0)], 1000, 1000);
  const { corners, place } = predictTile(divider(500, 500, 0), plane);
  const area = corners.reduce((sum, p, i) => {
    const q = corners[(i + 1) % 4];
    return sum + p.x * q.y - q.x * p.y;
  }, 0) / 2;
  expect(area).toBeCloseTo(GEOMETRY.tileWidth * GEOMETRY.tileLength * 100 * 100, 0);
  const far = (h: 0 | 1) => place(h, 0, GEOMETRY.tileLength / 2);
  expect(distance(far(0), corners[0])).toBeLessThan(distance(far(0), corners[3]));
  expect(distance(far(1), corners[2])).toBeLessThan(distance(far(1), corners[1]));
  // The second half reads upright: its u axis follows the divider.
  expect(place(1, 0.3, 0.5)).toEqual({ x: 530, y: 550 });
  expect(place(0, 0.3, 0.5).x).toBeCloseTo(470);
  expect(place(0, 0.3, 0.5).y).toBeCloseTo(450);
});

test('recovers camera tilt', async () => {
  for (const seed of [11, 12, 13]) {
    const scene: Scene = randomScene(seed, 12, { tiltDegrees: 15 });
    const dividers = agreeOnDivider(findCandidates(cv, await renderScene(scene)));
    expect(dividers).toHaveLength(12);
    const plane = fitPlane(dividers, scene.width, scene.height);
    for (const t of tileTruth(scene)) {
      const d = dividers.find((x) => distance(x.centre, t.centre) < 4)!;
      const { corners } = predictTile(d, plane);
      const error = (turn: number) =>
        Math.max(...corners.map((c, i) => distance(c, t.corners[(i + turn) % 4])));
      expect(Math.min(error(0), error(2)) / scene.unit).toBeLessThan(0.06);
    }
  }
});

test('gives up on one plane when the dividers disagree', () => {
  const mixed = spread.map((d, i) => ({ ...d, length: i % 2 ? 80 : 105 }));
  const plane = fitPlane(mixed, 1600, 1200);
  expect(plane.toFlat({ x: 50, y: 60 })).toEqual({ x: 50, y: 60 });
  // Each tile then takes its size from its own divider.
  const width = (d: Divider) => {
    const { corners } = predictTile(d, plane);
    return distance(corners[0], corners[1]);
  };
  expect(width(mixed[0])).toBeCloseTo(105 * GEOMETRY.tileWidth);
  expect(width(mixed[1])).toBeCloseTo(80 * GEOMETRY.tileWidth);
});
