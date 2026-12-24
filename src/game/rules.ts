export type Tile = [number, number];
export type DoubleBlank = 0 | 50;

export type Score =
  | { kind: 'tiles'; tiles: Tile[] }
  | { kind: 'typed'; points: number }
  | { kind: 'out' };

export interface Game {
  version: 1;
  players: string[];
  doubleBlank: DoubleBlank;
  /** The round being played, 0-12. */
  round: number;
  /** [round][player], always 13 rows. */
  scores: (Score | null)[][];
  finished: boolean;
}

export interface Standing {
  player: number;
  total: number;
  leading: boolean;
}

export interface Duplicate {
  tile: Tile;
  /** Another player's index, or a repeat within the same scan. */
  where: 'this-scan' | number;
}

export const ROUNDS = 13;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;

export function newGame(players: string[], doubleBlank: DoubleBlank): Game {
  const names = players.map((n) => n.trim());
  if (names.length < MIN_PLAYERS || names.length > MAX_PLAYERS)
    throw new Error(`A game needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players.`);
  if (names.some((n) => n === '')) throw new Error('Every player needs a name.');
  if (new Set(names.map((n) => n.toLocaleLowerCase())).size !== names.length)
    throw new Error('Each player needs a different name.');
  return {
    version: 1,
    players: names,
    doubleBlank,
    round: 0,
    scores: Array.from({ length: ROUNDS }, () => names.map(() => null)),
    finished: false,
  };
}

export function engineFor(round: number): number {
  return ROUNDS - 1 - round;
}

export function tilePoints([a, b]: Tile, doubleBlank: DoubleBlank): number {
  return a === 0 && b === 0 ? doubleBlank : a + b;
}

export function pointsFor(score: Score, doubleBlank: DoubleBlank): number {
  switch (score.kind) {
    case 'out':
      return 0;
    case 'typed':
      return score.points;
    case 'tiles':
      return score.tiles.reduce((sum, t) => sum + tilePoints(t, doubleBlank), 0);
  }
}

export function setScore(game: Game, round: number, player: number, score: Score): Game {
  return {
    ...game,
    scores: game.scores.map((row, r) =>
      r === round ? row.map((s, p) => (p === player ? score : s)) : row,
    ),
  };
}

export function canAdvance(game: Game): boolean {
  return !game.finished && game.scores[game.round].every((s) => s !== null);
}

export function advance(game: Game): Game {
  if (!canAdvance(game)) return game;
  return game.round === ROUNDS - 1 ? { ...game, finished: true } : { ...game, round: game.round + 1 };
}

export function endGame(game: Game): Game {
  return { ...game, finished: true };
}

export function standings(game: Game): Standing[] {
  const totals = game.players.map((_, player) =>
    game.scores.reduce((sum, row) => {
      const s = row[player];
      return s ? sum + pointsFor(s, game.doubleBlank) : sum;
    }, 0),
  );
  const best = Math.min(...totals);
  return totals
    .map((total, player) => ({ player, total, leading: total === best }))
    .sort((a, b) => a.total - b.total || a.player - b.player);
}

const tileKey = ([a, b]: Tile) => (a <= b ? `${a}|${b}` : `${b}|${a}`);

export function duplicateTiles(game: Game, round: number, player: number, tiles: Tile[]): Duplicate[] {
  const owners = new Map<string, number>();
  game.scores[round].forEach((s, p) => {
    if (p !== player && s?.kind === 'tiles') for (const t of s.tiles) owners.set(tileKey(t), p);
  });
  const seen = new Set<string>();
  const found: Duplicate[] = [];
  for (const tile of tiles) {
    const key = tileKey(tile);
    if (seen.has(key)) found.push({ tile, where: 'this-scan' });
    else if (owners.has(key)) found.push({ tile, where: owners.get(key)! });
    seen.add(key);
  }
  return found;
}
