import { existsSync } from 'node:fs';
import sharp from 'sharp';
import { beforeAll, expect, test } from 'vitest';
import { renderScene } from '../../../tests/support/render';
import { randomScene, tileTruth, type Scene } from '../../../tests/support/scene';
import type { Tile } from '../../game/rules';
import type { DetectedTile } from '../types';
import { loadCv, type CV } from './cv';
import { readTiles } from './readTiles';

let cv: CV;
beforeAll(async () => {
  ({ cv } = await loadCv());
});

const read = async (scene: Scene) => readTiles(cv, await renderScene(scene));
const centreOf = (t: DetectedTile) => ({
  x: t.corners.reduce((s, c) => s + c.x, 0) / 4,
  y: t.corners.reduce((s, c) => s + c.y, 0) / 4,
});

/** Each true tile is read at its own place, the right way round, with nothing extra. */
function expectAll(scene: Scene, found: DetectedTile[], flagged: 'none' | 'any' = 'none') {
  const truth = tileTruth(scene);
  expect(found).toHaveLength(truth.length);
  for (const t of truth) {
    const near = found.filter((f) => Math.hypot(centreOf(f).x - t.centre.x, centreOf(f).y - t.centre.y) < scene.unit / 3);
    expect(near, `tile ${t.tile}`).toHaveLength(1);
    const turned = Math.hypot(near[0].corners[0].x - t.corners[0].x, near[0].corners[0].y - t.corners[0].y) > scene.unit;
    const values = near[0].halves.map((h) => h.value);
    expect(turned ? values.reverse() : values).toEqual(t.tile);
    const cutOff = t.corners.some((c) => c.x < 0 || c.y < 0 || c.x > scene.width || c.y > scene.height);
    if (flagged === 'none' && !cutOff)
      expect({ tile: t.tile, reasons: near[0].halves.map((h) => h.reasons), review: near[0].needsReview })
        .toEqual({ tile: t.tile, reasons: [[], []], review: false });
  }
}

test('reads all 91 tiles', async () => {
  const deck: Tile[] = [];
  for (let a = 0; a <= 12; a++) for (let b = 0; b <= a; b++) deck.push([a, b]);
  for (let i = 0; i < deck.length; i += 13) {
    const scene = randomScene(100 + i, 13);
    scene.tiles.forEach((t, k) => (t.tile = deck[i + k]));
    expectAll(scene, await read(scene));
  }
});

test('reads 20 random scenes', async () => {
  for (let seed = 1; seed <= 20; seed++) {
    const scene = randomScene(seed, 5 + (seed % 11), {
      surface: 'wood', blur: (seed % 4) * 0.5, lightFalloff: (seed % 3) * 0.15, tiltDegrees: (seed % 5) * 2.5,
      strayBars: seed % 4,
    });
    expectAll(scene, await read(scene), 'any');
  }
});

test('reads touching tiles', async () => {
  const tiles: Tile[] = [[12, 12], [11, 10], [9, 8], [7, 6], [5, 4], [3, 2], [1, 0], [0, 0]];
  const scene: Scene = {
    width: 1000, height: 900, unit: 120,
    tiles: tiles.map((tile, i) => ({ tile, x: 275 + (i % 4) * 150, y: 300 + Math.floor(i / 4) * 300, angle: 0 })),
  };
  expectAll(scene, await read(scene));
});

test('reads 30 small tiles', async () => {
  const scene = randomScene(5, 30, { width: 2048, height: 1536, surface: 'wood', blur: 0.7 });
  expectAll(scene, await read(scene));
});

test('finds and flags a tile whose divider is hidden', async () => {
  const scene = randomScene(9, 7, { surface: 'wood' });
  scene.tiles[0] = { ...scene.tiles[0], tile: [5, 1], hideDivider: true };
  const found = await read(scene);
  expect(found).toHaveLength(7);
  const { x, y } = scene.tiles[0];
  const hidden = found.find((f) => Math.hypot(centreOf(f).x - x, centreOf(f).y - y) < scene.unit / 3)!;
  expect(hidden.needsReview).toBe(true);
  expect(hidden.halves.flatMap((h) => h.reasons)).toContain('partly-hidden');
  expect(found.filter((f) => f !== hidden && f.needsReview)).toEqual([]);
});

test('finds nothing on an empty table, even with stray bars', async () => {
  const empty: Scene = { width: 1200, height: 900, unit: 90, tiles: [] };
  expect(await read(empty)).toEqual([]);
  for (const surface of ['plain', 'wood'] as const)
    for (const seed of [1, 2, 3]) expect(await read({ ...empty, surface, seed, strayBars: 8 })).toEqual([]);
});

test('copes with blur, dim yellow light, tilt and noise together', async () => {
  for (let seed = 200; seed < 204; seed++) {
    const scene = randomScene(seed, 12, {
      width: 2048, height: 1536, surface: 'wood', blur: 2.5, lightFalloff: 0.6, warmth: 0.6, tiltDegrees: 15, noise: 8,
    });
    expectAll(scene, await read(scene));
  }
});

/**
 * The product shot breaks the one-plane rule: some tiles stand in racks, others
 * lie flat. The rack tiles face the camera, so nearly all of their upper halves
 * should still be found, and none may be wrong. Positions are the dividers of the fully visible upper halves.
 * The photo is the maker's, so it is not in the repository; without it, this is skipped.
 */
test.skipIf(!existsSync('reference/train_set.jpg'))('reads the real rack tiles in the reference photo', async () => {
  const { data, info } = await sharp('reference/train_set.jpg').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const found = readTiles(cv, { data: new Uint8ClampedArray(data), width: info.width, height: info.height });
  const upper: [x: number, y: number, value: number][] = [
    [134, 631, 5], [211, 602, 4], [290, 615, 4], [453, 598, 3], [583, 584, 1], [948, 612, 5], [1051, 588, 3], [1165, 608, 6],
  ];
  const seen = upper.flatMap(([x, y, value]) => {
    const tile = found.find((f) => Math.hypot(centreOf(f).x - x, centreOf(f).y - y) < 12);
    if (!tile) return [];
    const half = tile.halves[tile.corners[0].y < tile.corners[2].y ? 0 : 1];
    return [{ value, read: half.value, clear: half.reasons.length === 0 }];
  });
  expect(seen.length).toBeGreaterThanOrEqual(7);
  expect(seen.filter((h) => h.read !== h.value)).toEqual([]);
  // One is overlapped by its neighbour in the rack, and one is a borderline 6.
  expect(seen.filter((h) => h.clear).length).toBeGreaterThanOrEqual(5);
});

/** Wrong or missing numbers are acceptable only if something is flagged. */
function expectNoSilentError(scene: Scene, found: DetectedTile[]) {
  for (const t of tileTruth(scene)) {
    const near = found.find((f) => Math.hypot(centreOf(f).x - t.centre.x, centreOf(f).y - t.centre.y) < scene.unit * 0.6);
    expect(near, `tile ${t.tile} is reported`).toBeDefined();
    const right = near!.halves.map((h) => h.value).sort().join() === [...t.tile].sort().join();
    expect(right || near!.needsReview, `${t.tile} read as ${near!.halves.map((h) => h.value)}`).toBe(true);
  }
}
const four = (tile: Tile): Scene => ({
  width: 1000, height: 800, unit: 100,
  tiles: [
    { tile, x: 300, y: 400, angle: 0 }, { tile: [6, 3], x: 600, y: 250, angle: 40 },
    { tile: [2, 12], x: 800, y: 600, angle: 90 },
  ],
});

test('flags a tile cut off by the edge of the photo', async () => {
  for (const value of [1, 2, 3, 5, 8, 12])
    for (const y of [20, 40, 70, 100]) {
      const scene = four([value, 8]);
      scene.tiles[0].y = y;
      const found = await read(scene);
      const cut = found.find((f) => f.corners.some((c) => c.x < 400));
      expect(cut?.needsReview ?? true, `${value} at ${y}`).toBe(true);
      for (const f of found)
        for (const c of f.corners) {
          expect(c.y).toBeGreaterThanOrEqual(0);
          expect(c.x).toBeLessThanOrEqual(scene.width);
        }
    }
});

test('keeps and flags a tile lying partly under another', async () => {
  for (const [dx, dy, angle] of [[0, 170, 90], [0, 140, 90], [0, 125, 90], [0, 110, 90], [30, 135, 80], [100, 100, 0], [85, 60, 0], [-60, 180, 60]]) {
    const scene = four([6, 1]);
    scene.tiles.push({ tile: [4, 4], x: 300 + dx, y: 400 + dy, angle });
    const found = await read(scene);
    expect(found, `covering at ${dx},${dy}`).toHaveLength(4);
    expectNoSilentError(scene, found);
  }
});

test('never hides glare over pips', async () => {
  for (const value of [1, 3, 5, 7, 9, 11, 12])
    for (const [dx, r, strength] of [[0, 28, 1], [0, 45, 0.95], [0, 70, 0.85], [0, 70, 0.7], [38, 60, 0.8], [38, 60, 1]]) {
      const scene = four([0, value]);
      scene.glare = [{ x: 300 + dx, y: 462, r, strength }];
      expectNoSilentError(scene, await read(scene));
    }
});
