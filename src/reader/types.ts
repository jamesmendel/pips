/**
 * The boundary between the app and whatever reads tiles from a photo.
 *
 * A reader reports tiles, never scores. It alone decides what needs review:
 * confidence scales differ between engines, so raw confidence stays inside.
 */
export interface Point {
  x: number;
  y: number;
}

export type ReviewReason = 'unclear-count' | 'unknown-layout' | 'colour-mismatch' | 'partly-hidden';

export interface HalfReading {
  /** 0-12 */
  value: number;
  /** Empty when confident. */
  reasons: ReviewReason[];
}

export interface DetectedTile {
  /** Clockwise, in photo pixels. */
  corners: [Point, Point, Point, Point];
  /** The first half borders corners 0-1, the second borders corners 2-3. */
  halves: [HalfReading, HalfReading];
  needsReview: boolean;
}

export interface ScanResult {
  readerId: string;
  photoSize: { width: number; height: number };
  tiles: DetectedTile[];
  elapsedMs: number;
}

export interface TileReader {
  readonly id: string;
  /** Fetch and warm up. Safe to call more than once. */
  load(): Promise<void>;
  /** An empty tile list means none were found; rejects only if the reader fails. */
  read(photo: ImageBitmap): Promise<ScanResult>;
  dispose(): void;
}
