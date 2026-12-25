import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { newGame, setScore } from './rules';
import { loadGame, saveGame } from './storage';

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
});
afterEach(() => vi.unstubAllGlobals());

const game = setScore(setScore(newGame(['Ana', 'Ben'], 50), 0, 0, { kind: 'tiles', tiles: [[7, 4]] }), 0, 1, { kind: 'out' });

test('nothing saved', () => {
  expect(loadGame()).toEqual({ status: 'none' });
});
test('a saved game comes back unchanged', () => {
  expect(saveGame(game)).toBe(true);
  expect(loadGame()).toEqual({ status: 'ok', game });
});
test('a round sat out comes back unchanged', () => {
  const away = setScore(game, 0, 1, { kind: 'skipped' });
  saveGame(away);
  expect(loadGame()).toEqual({ status: 'ok', game: away });
});
test('damaged or foreign saves are unreadable', () => {
  const broken = [
    '{oops', 'null', '[]', JSON.stringify({ ...game, version: 2 }), JSON.stringify({ ...game, players: ['Ana'] }),
    JSON.stringify({ ...game, scores: [] }), JSON.stringify({ ...game, round: 13 }), JSON.stringify({ ...game, doubleBlank: 7 }),
    JSON.stringify({ ...game, scores: game.scores.map(() => [{ kind: 'typed', points: 'x' }, null]) }),
    JSON.stringify({ ...game, scores: game.scores.map(() => [{ kind: 'tiles', tiles: [[13, 0]] }, null]) }),
  ];
  for (const text of broken) {
    store.set('pipcounter.game', text);
    expect(loadGame(), text.slice(0, 60)).toEqual({ status: 'unreadable' });
  }
});
test('reports when the browser refuses to store', () => {
  vi.stubGlobal('localStorage', {
    getItem: () => { throw new Error('denied'); },
    setItem: () => { throw new Error('full'); },
  });
  expect(saveGame(game)).toBe(false);
  expect(loadGame()).toEqual({ status: 'none' });
});
