import { expect, test } from 'vitest';
import {
  advance, canAdvance, duplicateTiles, endGame, engineFor, newGame, pointsFor, setScore, standings,
  type Score,
} from './rules';

const g = () => newGame(['Ana', 'Ben'], 0);

test('rejects bad names', () => {
  for (const p of [['Ana'], ['Ana', ' '], ['Ana', 'ana'], Array.from({ length: 9 }, (_, i) => `P${i}`)])
    expect(() => newGame(p, 0)).toThrow();
});
test('trims names', () => {
  expect(newGame([' Ana ', 'Ben'], 0).players).toEqual(['Ana', 'Ben']);
});
test('engines run 12 to 0', () => {
  expect([engineFor(0), engineFor(12)]).toEqual([12, 0]);
});
test('double blank uses the house rule', () => {
  const s: Score = { kind: 'tiles', tiles: [[0, 0], [7, 4]] };
  expect(pointsFor(s, 0)).toBe(11);
  expect(pointsFor(s, 50)).toBe(61);
  expect(pointsFor({ kind: 'out' }, 50)).toBe(0);
  expect(pointsFor({ kind: 'typed', points: 17 }, 50)).toBe(17);
});
test('advances only when everyone has a score', () => {
  let x = setScore(g(), 0, 0, { kind: 'out' });
  expect(canAdvance(x)).toBe(false);
  expect(advance(x)).toEqual(x);
  x = setScore(x, 0, 1, { kind: 'typed', points: 9 });
  expect(advance(x).round).toBe(1);
});
test('the game finishes after the thirteenth round', () => {
  let x = g();
  for (let r = 0; r < 13; r++) {
    x = setScore(setScore(x, r, 0, { kind: 'out' }), r, 1, { kind: 'out' });
    expect(x.finished).toBe(false);
    x = advance(x);
  }
  expect(x.finished).toBe(true);
  expect(x.round).toBe(12);
});
test('can end early', () => {
  expect(endGame(g()).finished).toBe(true);
});
test('ties share the lead', () => {
  expect(standings(g()).every((s) => s.leading)).toBe(true);
});
test('lowest total leads', () => {
  const x = setScore(setScore(g(), 0, 0, { kind: 'typed', points: 30 }), 0, 1, { kind: 'typed', points: 4 });
  expect(standings(x)).toEqual([
    { player: 1, total: 4, leading: true },
    { player: 0, total: 30, leading: false },
  ]);
});
test('editing an old round changes totals', () => {
  let x = setScore(g(), 0, 0, { kind: 'typed', points: 30 });
  const before = structuredClone(x);
  const y = setScore(x, 0, 0, { kind: 'typed', points: 5 });
  expect(standings(y).find((s) => s.player === 0)!.total).toBe(5);
  expect(x).toEqual(before);
});
test('finds duplicates in either orientation', () => {
  const x = setScore(g(), 0, 0, { kind: 'tiles', tiles: [[7, 4]] });
  expect(duplicateTiles(x, 0, 1, [[4, 7]])).toEqual([{ tile: [4, 7], where: 0 }]);
  expect(duplicateTiles(x, 0, 1, [[1, 2], [2, 1]])).toEqual([{ tile: [2, 1], where: 'this-scan' }]);
  expect(duplicateTiles(x, 1, 1, [[4, 7]])).toEqual([]);
  expect(duplicateTiles(x, 0, 0, [[4, 7]])).toEqual([]);
});
