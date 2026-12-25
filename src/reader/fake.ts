import type { DetectedTile, HalfReading, ScanResult, TileReader } from './types';

const half = (value: number, reasons: HalfReading['reasons'] = []): HalfReading => ({ value, reasons });

/** Three tiles side by side: 7|4, 12|3 and a doubtful 10|6. */
function defaultTiles(width: number, height: number, markAll: boolean): DetectedTile[] {
  const pairs: [HalfReading, HalfReading][] = [
    [half(7), half(4)],
    [half(12), half(3)],
    [half(10, markAll ? ['unclear-count', 'unknown-layout', 'partly-hidden'] : ['unclear-count']), half(6)],
  ];
  const w = Math.min(width * 0.2, height * 0.4);
  return pairs.map((halves, i) => {
    const left = width * (0.08 + 0.3 * i);
    const top = height * 0.1;
    return {
      corners: [
        { x: left, y: top },
        { x: left + w, y: top },
        { x: left + w, y: top + 2 * w },
        { x: left, y: top + 2 * w },
      ],
      halves,
      needsReview: markAll || halves.some((h) => h.reasons.length > 0),
    };
  });
}

/**
 * A scripted reader for UI tests. It looks only at the middle pixel:
 * white means "no tiles", pure red "the reader broke", pure blue "mark every tile".
 */
export class FakeReader implements TileReader {
  readonly id = 'fake';
  private disposed = false;

  constructor(private readonly next?: DetectedTile[] | Error) {}

  async load(): Promise<void> {}

  async read(photo: ImageBitmap): Promise<ScanResult> {
    if (this.disposed) throw new Error('The reader has been closed.');
    if (this.next instanceof Error) throw this.next;
    const { width, height } = photo;
    const [r, g, b] = middlePixel(photo);
    if (r > 250 && g < 5 && b < 5) throw new Error('The reader broke, as asked.');
    const isBlue = r < 5 && g < 5 && b > 250;
    const isBlank = r > 250 && g > 250 && b > 250;
    return {
      readerId: this.id,
      photoSize: { width, height },
      tiles: isBlank ? [] : (this.next ?? defaultTiles(width, height, isBlue)),
      elapsedMs: 0,
    };
  }

  dispose(): void {
    this.disposed = true;
  }
}

function middlePixel(photo: ImageBitmap): Uint8ClampedArray {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(photo, photo.width >> 1, photo.height >> 1, 1, 1, 0, 0, 1, 1);
  return ctx.getImageData(0, 0, 1, 1).data;
}
