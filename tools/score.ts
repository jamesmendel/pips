import type { Tile } from '../src/game/rules';
import type { DetectedTile } from '../src/reader/types';

export interface PhotoScore {
  found: number;
  expected: number;
  correct: number;
  /** Fixes the scorekeeper would have to make. */
  corrections: number;
  /** Wrong tiles that were not flagged: the dangerous kind. */
  silentWrong: number;
}

const key = (a: number, b: number) => (a <= b ? `${a}|${b}` : `${b}|${a}`);

export function scorePhoto(expected: Tile[], got: DetectedTile[]): PhotoScore {
  const left = expected.map(([a, b]) => key(a, b));
  const wrong = got.filter(({ halves: [a, b] }) => {
    const i = left.indexOf(key(a.value, b.value));
    if (i >= 0) left.splice(i, 1);
    return i < 0;
  });
  return {
    found: got.length,
    expected: expected.length,
    correct: got.length - wrong.length,
    corrections: Math.max(left.length, wrong.length),
    silentWrong: wrong.filter((t) => !t.needsReview).length,
  };
}

const MIN_PHOTOS = 20;
/** At least 9 in 10 scans need no more than one correction. */
const MIN_EASY = 0.9;
/** No more than 1 in 20 scans has a wrong tile that was not flagged. */
const MAX_SILENT = 0.05;

export interface Summary {
  easyShare: number;
  silentShare: number;
  verdict: 'KEEP' | 'REPLACE' | 'not enough photos for a verdict';
}

export function summarise(scores: PhotoScore[]): Summary {
  const share = (test: (s: PhotoScore) => boolean) => scores.filter(test).length / Math.max(1, scores.length);
  const easyShare = share((s) => s.corrections <= 1);
  const silentShare = share((s) => s.silentWrong > 0);
  const passes = easyShare >= MIN_EASY && silentShare <= MAX_SILENT;
  return {
    easyShare,
    silentShare,
    verdict: scores.length < MIN_PHOTOS ? 'not enough photos for a verdict' : passes ? 'KEEP' : 'REPLACE',
  };
}
