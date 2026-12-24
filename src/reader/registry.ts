import { FakeReader } from './fake';
import type { TileReader } from './types';

/** The only place that names a concrete reader. Swap engines here. */
export function createReader(): TileReader {
  return new FakeReader();
}
