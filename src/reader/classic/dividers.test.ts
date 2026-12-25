import { beforeAll, expect, test } from 'vitest';
import { renderScene } from '../../../tests/support/render';
import { randomScene, tileTruth, type Scene } from '../../../tests/support/scene';
import type { Tile } from '../../game/rules';
import { loadCv, type CV } from './cv';
import { agreeOnDivider, findCandidates, type Divider } from './dividers';

let cv: CV;
beforeAll(async () => {
  ({ cv } = await loadCv());
});

async function detect(scene: Scene): Promise<Divider[]> {
  return agreeOnDivider(findCandidates(cv, await renderScene(scene)));
}

/** Every true divider is found once, and nothing else is. */
function expectExactly(scene: Scene, found: Divider[]) {
  const truth = tileTruth(scene);
  expect(found).toHaveLength(truth.length);
  for (const t of truth) {
    const near = found.filter((d) => Math.hypot(d.centre.x - t.centre.x, d.centre.y - t.centre.y) < 3);
    expect(near, `divider of ${t.tile}`).toHaveLength(1);
  }
}

const row = (tiles: Tile[], options: Partial<Scene> = {}): Scene => ({
  width: 1200, height: 500, unit: 110,
  tiles: tiles.map((tile, i) => ({ tile, x: 150 + i * 250, y: 250, angle: 0 })),
  ...options,
});

test('finds every divider at any angle', async () => {
  const scene: Scene = {
    width: 1600, height: 1200, unit: 100,
    tiles: Array.from({ length: 12 }, (_, i) => ({
      tile: [i, 12 - i] as Tile, x: 220 + (i % 4) * 380, y: 200 + Math.floor(i / 4) * 390, angle: i * 15,
    })),
  };
  const found = await detect(scene);
  expectExactly(scene, found);
  for (const t of scene.tiles) {
    const d = found.find((f) => Math.hypot(f.centre.x - t.x, f.centre.y - t.y) < 3)!;
    const turn = Math.abs((((d.angle * 180) / Math.PI - t.angle) % 180) + 180) % 180;
    expect(Math.min(turn, 180 - turn)).toBeLessThan(2);
    expect(d.length / 100).toBeGreaterThan(0.95);
    expect(d.length / 100).toBeLessThan(1.05);
  }
});

test('ignores stray bars', async () => {
  for (const seed of [1, 2, 3]) {
    const scene = randomScene(seed, 8, { strayBars: 6, surface: 'wood' });
    expectExactly(scene, await detect(scene));
  }
});

test('does not mistake rows of dark pips', async () => {
  const scene = row([[9, 9], [11, 11], [12, 12]], { blur: 2 });
  expectExactly(scene, await detect(scene));
});

test('works in warm uneven light', async () => {
  const scene = randomScene(4, 8, { warmth: 0.4, lightFalloff: 0.4, surface: 'wood' });
  expectExactly(scene, await detect(scene));
});

test('finds the divider of a single tile, even a double blank', async () => {
  const scene = row([[0, 0]]);
  expectExactly(scene, await detect(scene));
});

test('finds nothing on an empty table', async () => {
  expect(await detect(row([], { surface: 'wood' }))).toEqual([]);
});
