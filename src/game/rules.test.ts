import { expect, test } from 'vitest';
import {
  advance, canAdvance, clearScore, duplicateTiles, endGame, engineFor, newGame, pointsFor, setScore, standings,
  type Game, type Score,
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
    { player: 1, total: 4, missed: 0, added: 0, leading: true },
    { player: 0, total: 30, missed: 0, added: 0, leading: false },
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

/** One row per round: a number is points, 'x' a round sat out, null not entered. */
const played = (names: string[], rows: (number | 'x' | null)[][]): Game => {
  let game = newGame(names, 0);
  rows.forEach((row, r) =>
    row.forEach((v, p) => {
      if (v !== null) game = setScore(game, r, p, v === 'x' ? { kind: 'skipped' } : { kind: 'typed', points: v });
    }),
  );
  return { ...game, round: rows.length - 1 };
};
const of = (game: Game, player: number) => standings(game).find((s) => s.player === player)!;

test('a missed round counts as the average of those who played it', () => {
  const x = played(['Ana', 'Ben', 'Cy'], [[0, 10, 20], ['x', 11, 20], [5, 'x', 'x']]);
  expect(of(x, 0)).toEqual({ player: 0, total: 21, missed: 1, added: 16, leading: true });
  expect(of(x, 1)).toEqual({ player: 1, total: 26, missed: 1, added: 5, leading: false });
  expect(of(x, 2)).toEqual({ player: 2, total: 45, missed: 1, added: 5, leading: false });
});
test('one lucky round and sitting out the rest does not beat playing well', () => {
  const x = played(['Ana', 'Ben', 'Cy'], [[0, 5, 30], ['x', 2, 30], ['x', 2, 30], ['x', 2, 30]]);
  expect(standings(x)[0]).toMatchObject({ player: 1, leading: true });
});
test('someone who never played cannot win or tie', () => {
  const x = played(['Ana', 'Ben'], [['x', 10], ['x', 20]]);
  expect(standings(x)).toEqual([
    { player: 1, total: 30, missed: 0, added: 0, leading: true },
    { player: 0, total: 30, missed: 2, added: 30, leading: false },
  ]);
});
test('a score not entered yet is no missed round until the game ends', () => {
  const x = played(['Ana', 'Ben'], [[10, 10], [null, 8]]);
  expect(of(x, 0)).toMatchObject({ total: 10, missed: 0 });
  expect(of(endGame(x), 0)).toMatchObject({ total: 18, missed: 1, added: 8 });
});
test('rounds nobody played count for nobody', () => {
  const x = endGame(played(['Ana', 'Ben'], [[1, 2], ['x', 'x'], [null, null]]));
  expect(standings(x).map((s) => [s.total, s.missed])).toEqual([[1, 0], [2, 0]]);
});
test('someone sitting out stays out in the next round until brought back', () => {
  let x = advance(played(['Ana', 'Ben'], [['x', 4]]));
  expect(x.round).toBe(1);
  expect(x.scores[1]).toEqual([{ kind: 'skipped' }, null]);
  x = clearScore(x, 1, 0);
  expect(x.scores[1]).toEqual([null, null]);
});
test('a round needs somebody playing', () => {
  expect(canAdvance(played(['Ana', 'Ben'], [['x', 'x']]))).toBe(false);
  expect(canAdvance(played(['Ana', 'Ben'], [['x', 3]]))).toBe(true);
});
