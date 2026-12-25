import type { DetectedTile } from '../types';
import { loadCv } from './cv';
import { readTiles } from './readTiles';

export type Request = { id: number; photo: ImageBitmap | null };
export type Response = { id: number; tiles: DetectedTile[] } | { id: number; error: string };

const MAX_SIDE = 2048;

/** Draws the photo at working size and reads it. Corners come back in photo pixels. */
async function read(photo: ImageBitmap): Promise<DetectedTile[]> {
  const { cv } = await loadCv();
  const shrink = Math.min(1, MAX_SIDE / Math.max(photo.width, photo.height));
  const width = Math.max(1, Math.round(photo.width * shrink));
  const height = Math.max(1, Math.round(photo.height * shrink));
  const ctx = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('This browser cannot process photos.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, 0, 0, width, height);
  const [sx, sy] = [photo.width / width, photo.height / height];
  photo.close();
  const tiles = readTiles(cv, ctx.getImageData(0, 0, width, height));
  for (const tile of tiles)
    tile.corners = tile.corners.map((c) => ({ x: c.x * sx, y: c.y * sy })) as DetectedTile['corners'];
  return tiles;
}

self.onmessage = async ({ data: { id, photo } }: MessageEvent<Request>) => {
  let response: Response;
  try {
    if (photo === null) await loadCv();
    response = { id, tiles: photo === null ? [] : await read(photo) };
  } catch (error) {
    response = { id, error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(response);
};
