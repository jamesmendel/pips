import type { DetectedTile, ScanResult, TileReader } from '../types';
import type { Request, Response } from './worker';

interface Waiting {
  resolve(tiles: DetectedTile[]): void;
  reject(error: Error): void;
}

/** Finds the centre dividers and reads each tile from there, in a background thread. */
export class ClassicReader implements TileReader {
  readonly id = 'classic';
  private worker: Worker | null = null;
  private loading: Promise<void> | null = null;
  private disposed = false;
  private nextId = 0;
  private readonly waiting = new Map<number, Waiting>();

  load(): Promise<void> {
    this.loading ??= this.ask(null).then(
      () => undefined,
      (error) => {
        this.loading = null; // Allow another try, for example once back online.
        throw error;
      },
    );
    return this.loading;
  }

  async read(photo: ImageBitmap): Promise<ScanResult> {
    const started = performance.now();
    const { width, height } = photo;
    await this.load();
    // The worker takes ownership of what it is sent, so send a copy.
    const tiles = await this.ask(await createImageBitmap(photo));
    return { readerId: this.id, photoSize: { width, height }, tiles, elapsedMs: performance.now() - started };
  }

  dispose(): void {
    this.disposed = true;
    this.stop(new Error('The reader has been closed.'));
  }

  private ask(photo: ImageBitmap | null): Promise<DetectedTile[]> {
    if (this.disposed) return Promise.reject(new Error('The reader has been closed.'));
    this.worker ??= this.start();
    const worker = this.worker;
    return new Promise((resolve, reject) => {
      const request: Request = { id: this.nextId++, photo };
      this.waiting.set(request.id, { resolve, reject });
      worker.postMessage(request, photo ? [photo] : []);
    });
  }

  private start(): Worker {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<Response>) => {
      const waiting = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      if ('error' in data) waiting?.reject(new Error(data.error));
      else waiting?.resolve(data.tiles);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      this.stop(new Error(event.message || 'The tile reader stopped working.'));
    };
    return worker;
  }

  private stop(error: Error): void {
    this.worker?.terminate();
    this.worker = null;
    this.loading = null;
    for (const { reject } of this.waiting.values()) reject(error);
    this.waiting.clear();
  }
}
