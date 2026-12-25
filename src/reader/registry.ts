import { ClassicReader } from './classic';
import { FakeReader } from './fake';
import type { TileReader } from './types';

/** The only place that names a concrete reader. Swap engines here. */
export function createReader(): TileReader {
  return import.meta.env.VITE_READER === 'fake' ? new FakeReader() : new ClassicReader();
}
