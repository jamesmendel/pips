import type { DetectedTile } from '../types';
import { loadCv } from './cv';
import { readTiles } from './readTiles';

export type Request = { id: number; photo: ImageBitmap | null };
export type Response = { id: number; tiles: DetectedTile[] } | { id: number; error: string };

async function read(photo: ImageBitmap): Promise<DetectedTile[]> {
  const { cv } = await loadCv();
  const { width, height } = photo;
  const ctx = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('This browser cannot process photos.');
  ctx.drawImage(photo, 0, 0);
  photo.close();
  return readTiles(cv, ctx.getImageData(0, 0, width, height));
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
