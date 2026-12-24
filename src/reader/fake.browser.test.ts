import { expect, test } from 'vitest';
import { readerContract } from './contract';
import { FakeReader } from './fake';
import { createReader } from './registry';
import type { DetectedTile } from './types';

async function photo(fill: string): Promise<ImageBitmap> {
  const canvas = document.createElement('canvas');
  canvas.width = 400;
  canvas.height = 300;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, 400, 300);
  return createImageBitmap(canvas);
}
const blank = () => photo('#fff');
const table = () => photo('#642');

const one: DetectedTile = {
  corners: [{ x: 10, y: 10 }, { x: 60, y: 10 }, { x: 60, y: 110 }, { x: 10, y: 110 }],
  halves: [{ value: 3, reasons: [] }, { value: 5, reasons: ['unclear-count'] }],
  needsReview: true,
};

readerContract('FakeReader', () => new FakeReader([one]), { blank, oneTile: table });

test('the default script has two clear tiles and one doubtful one', async () => {
  const { tiles } = await new FakeReader().read(await table());
  expect(tiles.map((t) => t.halves.map((h) => h.value))).toEqual([[7, 4], [12, 3], [10, 6]]);
  expect(tiles.map((t) => t.needsReview)).toEqual([false, false, true]);
  expect(tiles[2].halves[0].reasons).toEqual(['unclear-count']);
});

test('can be told to fail', async () => {
  await expect(new FakeReader(new Error('broken')).read(await table())).rejects.toThrow('broken');
});

test('the registry supplies a reader', () => {
  const reader = createReader();
  expect(typeof reader.read).toBe('function');
  reader.dispose();
});
