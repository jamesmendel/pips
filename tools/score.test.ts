import { expect, test } from 'vitest';
import type { Tile } from '../src/game/rules';
import type { DetectedTile } from '../src/reader/types';
import { scorePhoto, summarise, type PhotoScore } from './score';

const got = (a: number, b: number, needsReview = false): DetectedTile => ({
  corners: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }],
  halves: [{ value: a, reasons: [] }, { value: b, reasons: [] }],
  needsReview,
});
const hand: Tile[] = [[7, 4], [12, 3]];

test('a perfect scan, whichever way round the tiles are', () => {
  expect(scorePhoto(hand, [got(3, 12), got(7, 4)])).toEqual({ found: 2, expected: 2, correct: 2, corrections: 0, silentWrong: 0 });
});
test('a wrong tile that was flagged', () => {
  expect(scorePhoto(hand, [got(7, 4), got(11, 3, true)])).toMatchObject({ correct: 1, corrections: 1, silentWrong: 0 });
});
test('a wrong tile that was not flagged', () => {
  expect(scorePhoto(hand, [got(7, 4), got(11, 3)])).toMatchObject({ correct: 1, corrections: 1, silentWrong: 1 });
});
test('a missed tile', () => {
  expect(scorePhoto(hand, [got(7, 4)])).toMatchObject({ found: 1, correct: 1, corrections: 1, silentWrong: 0 });
});
test('a tile read twice counts once', () => {
  expect(scorePhoto(hand, [got(7, 4), got(4, 7), got(12, 3)])).toMatchObject({ correct: 2, corrections: 1, silentWrong: 1 });
});

const good: PhotoScore = { found: 5, expected: 5, correct: 5, corrections: 0, silentWrong: 0 };
const messy: PhotoScore = { ...good, correct: 3, corrections: 2 };
const sneaky: PhotoScore = { ...good, correct: 4, corrections: 1, silentWrong: 1 };
const twenty = (...odd: PhotoScore[]) => [...odd, ...Array<PhotoScore>(20 - odd.length).fill(good)];

test('the verdict follows the agreed limits', () => {
  expect(summarise(twenty(messy, messy, sneaky)).verdict).toBe('KEEP');
  expect(summarise(twenty(messy, messy, messy)).verdict).toBe('REPLACE');
  expect(summarise(twenty(sneaky, sneaky)).verdict).toBe('REPLACE');
  expect(summarise(twenty().slice(1)).verdict).toBe('not enough photos for a verdict');
});
