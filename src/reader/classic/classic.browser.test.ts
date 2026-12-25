import { expect, test } from 'vitest';
import { randomScene, sceneSvg, tileTruth, type Scene } from '../../../tests/support/scene';
import { readerContract } from '../contract';
import { createReader } from '../registry';
import { ClassicReader } from './index';

async function draw(scene: Scene): Promise<HTMLCanvasElement> {
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sceneSvg(scene))}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [scene.width, scene.height];
  canvas.getContext('2d')!.drawImage(image, 0, 0);
  return canvas;
}
const photo = async (scene: Scene) => createImageBitmap(await draw(scene));

const empty: Scene = { width: 800, height: 600, unit: 100, tiles: [] };
const single: Scene = { ...empty, tiles: [{ tile: [11, 3], x: 400, y: 300, angle: 30 }] };

readerContract('ClassicReader', () => new ClassicReader(), {
  blank: () => photo(empty),
  oneTile: () => photo(single),
});

const values = (tiles: { halves: { value: number }[] }[]) =>
  tiles.map((t) => t.halves.map((h) => h.value).sort((a, b) => a - b).join('|')).sort();
const expected = (scene: Scene) => scene.tiles.map((t) => [...t.tile].sort((a, b) => a - b).join('|')).sort();

test('the registry supplies the classic reader', () => {
  const reader = createReader();
  expect(reader.id).toBe('classic');
  reader.dispose();
});

test('reads a photo larger than its working size, in photo pixels', async () => {
  const scene = randomScene(21, 10, { width: 4000, height: 3000, unit: 230 });
  const reader = new ClassicReader();
  const { tiles } = await reader.read(await photo(scene));
  reader.dispose();
  expect(values(tiles)).toEqual(expected(scene));
  for (const t of tileTruth(scene))
    expect(tiles.some((f) => [0, 2].some((i) => Math.hypot(f.corners[i].x - t.corners[0].x, f.corners[i].y - t.corners[0].y) < 25))).toBe(true);
});

test('sends the worker a small copy of a large photo', async () => {
  const sent: number[] = [];
  const original = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) {
    const { photo } = args[0] as { photo: ImageBitmap | null };
    if (photo) sent.push(Math.max(photo.width, photo.height));
    return (original as (...a: unknown[]) => void).apply(this, args);
  } as typeof original;
  const reader = new ClassicReader();
  try {
    const { photoSize } = await reader.read(await photo({ ...empty, width: 5000, height: 3000 }));
    expect(photoSize).toEqual({ width: 5000, height: 3000 });
    expect(sent).toEqual([2048]);
  } finally {
    Worker.prototype.postMessage = original;
    reader.dispose();
  }
});

/** Adds an EXIF block saying "turn a quarter clockwise to view". */
function withOrientation6(jpeg: Uint8Array): Uint8Array {
  const exif = [
    0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0, 0,
    0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8, 0, 1,
    0x01, 0x12, 0x00, 0x03, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0,
  ];
  return new Uint8Array([...jpeg.slice(0, 2), ...exif, ...jpeg.slice(2)]);
}

test('reads a phone photo stored sideways', async () => {
  const scene = randomScene(22, 6, { width: 1200, height: 1600 });
  const upright = await draw(scene);
  const stored = document.createElement('canvas');
  [stored.width, stored.height] = [1600, 1200];
  const ctx = stored.getContext('2d')!;
  ctx.translate(0, 1200);
  ctx.rotate(-Math.PI / 2);
  ctx.drawImage(upright, 0, 0);
  const blob = await new Promise<Blob>((done) => stored.toBlob((b) => done(b!), 'image/jpeg', 0.92));
  const bytes = withOrientation6(new Uint8Array(await blob.arrayBuffer()));
  const file = new File([bytes as BlobPart], 'IMG_1.jpg', { type: 'image/jpeg' });

  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  expect([bitmap.width, bitmap.height]).toEqual([1200, 1600]);
  const reader = new ClassicReader();
  const { tiles } = await reader.read(bitmap);
  reader.dispose();
  expect(values(tiles)).toEqual(expected(scene));
  for (const t of tileTruth(scene))
    expect(tiles.some((f) => [0, 2].some((i) => Math.hypot(f.corners[i].x - t.corners[0].x, f.corners[i].y - t.corners[0].y) < 15))).toBe(true);
});
