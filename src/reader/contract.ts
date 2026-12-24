import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { TileReader } from './types';

export interface ContractSamples {
  /** A photo with nothing in it. */
  blank: () => Promise<ImageBitmap>;
  /** A photo of exactly one tile. */
  oneTile: () => Promise<ImageBitmap>;
}

/** Every tile reader must pass these tests, whatever is inside it. */
export function readerContract(name: string, make: () => TileReader, samples: ContractSamples): void {
  describe(`${name} meets the reader contract`, () => {
    let reader: TileReader;
    beforeEach(() => {
      reader = make();
    });
    afterEach(() => reader.dispose());

    test('has an id, and reports it', async () => {
      expect(reader.id).not.toBe('');
      expect((await reader.read(await samples.blank())).readerId).toBe(reader.id);
    });

    test('loading twice is harmless', async () => {
      await reader.load();
      await reader.load();
      expect((await reader.read(await samples.oneTile())).tiles).toHaveLength(1);
    });

    test('a blank photo has no tiles', async () => {
      const photo = await samples.blank();
      const result = await reader.read(photo);
      expect(result.tiles).toEqual([]);
      expect(result.photoSize).toEqual({ width: photo.width, height: photo.height });
    });

    test('a tile is well formed and in photo pixels', async () => {
      const photo = await samples.oneTile();
      const result = await reader.read(photo);
      expect(result.photoSize).toEqual({ width: photo.width, height: photo.height });
      expect(result.elapsedMs).toBeGreaterThanOrEqual(0);
      expect(result.tiles).toHaveLength(1);
      for (const tile of result.tiles) {
        expect(tile.corners).toHaveLength(4);
        for (const c of tile.corners) {
          expect(c.x).toBeGreaterThanOrEqual(-5);
          expect(c.y).toBeGreaterThanOrEqual(-5);
          expect(c.x).toBeLessThanOrEqual(photo.width + 5);
          expect(c.y).toBeLessThanOrEqual(photo.height + 5);
        }
        expect(tile.halves).toHaveLength(2);
        for (const h of tile.halves) {
          expect(Number.isInteger(h.value)).toBe(true);
          expect(h.value).toBeGreaterThanOrEqual(0);
          expect(h.value).toBeLessThanOrEqual(12);
          if (h.reasons.length > 0) expect(tile.needsReview).toBe(true);
        }
      }
    });

    test('leaves the photo usable', async () => {
      const photo = await samples.oneTile();
      await reader.read(photo);
      const canvas = document.createElement('canvas');
      canvas.width = photo.width;
      canvas.height = photo.height;
      expect(photo.width).toBeGreaterThan(0);
      expect(() => canvas.getContext('2d')!.drawImage(photo, 0, 0)).not.toThrow();
    });

    test('answers overlapping reads separately', async () => {
      const [a, b] = await Promise.all([
        reader.read(await samples.oneTile()),
        reader.read(await samples.blank()),
      ]);
      expect([a.tiles.length, b.tiles.length]).toEqual([1, 0]);
    });

    test('refuses to read after being disposed', async () => {
      const photo = await samples.blank();
      reader.dispose();
      await expect(reader.read(photo)).rejects.toThrow();
    });
  });
}
