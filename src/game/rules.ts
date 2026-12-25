export type Tile = [number, number];
export type DoubleBlank = 0 | 50;

/** A score earned by playing the round. */
export type PlayedScore =
  | { kind: 'tiles'; tiles: Tile[] }
  | { kind: 'typed'; points: number }
  /** Played every tile, so nothing is left to count. */
  | { kind: 'out' };

/** `skipped` means the player sat the round out. */
export type Score = PlayedScore | { kind: 'skipped' };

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
  /** Points earned, plus those added for missed rounds. */
  total: number;
  missed: number;
  added: number;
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

export const hasPlayed = (score: Score | null): score is PlayedScore => score !== null && score.kind !== 'skipped';

export function pointsFor(score: PlayedScore, doubleBlank: DoubleBlank): number {
  switch (score.kind) {
    case 'out':
      return 0;
    case 'typed':
      return score.points;
    case 'tiles':
      return score.tiles.reduce((sum, t) => sum + tilePoints(t, doubleBlank), 0);
  }
}

export function setScore(game: Game, round: number, player: number, score: Score | null): Game {
  return {
    ...game,
    scores: game.scores.map((row, r) =>
      r === round ? row.map((s, p) => (p === player ? score : s)) : row,
    ),
  };
}

export const clearScore = (game: Game, round: number, player: number): Game => setScore(game, round, player, null);

export function canAdvance(game: Game): boolean {
  const row = game.scores[game.round];
  return !game.finished && row.every((s) => s !== null) && row.some(hasPlayed);
}

/** Moves to the next round. Anyone sitting out stays out until brought back. */
export function advance(game: Game): Game {
  if (!canAdvance(game)) return game;
  if (game.round === ROUNDS - 1) return { ...game, finished: true };
  const round = game.round + 1;
  return game.scores[round - 1].reduce<Game>(
    (next, score, player) =>
      score?.kind === 'skipped' && next.scores[round][player] === null ? setScore(next, round, player, score) : next,
    { ...game, round },
  );
}

export function endGame(game: Game): Game {
  return { ...game, finished: true };
}

/** What a missed round counts as: the average of those who played it, or null if nobody did. */
export function roundAverage(game: Game, round: number): number | null {
  const points = game.scores[round].filter(hasPlayed).map((s) => pointsFor(s, game.doubleBlank));
  return points.length ? Math.round(points.reduce((a, b) => a + b, 0) / points.length) : null;
}

/** A blank is a score still to come while the game goes on, and a missed round once it is over. */
export const isMissed = (game: Game, round: number, player: number): boolean => {
  const score = game.scores[round][player];
  return score?.kind === 'skipped' || (score === null && game.finished);
};

/** Lowest total first. Someone who has played no round at all comes last and cannot win. */
export function standings(game: Game): Standing[] {
  const averages = game.scores.map((_, round) => roundAverage(game, round));
  const table = game.players.map((_, player) => {
    let [earned, added, missed, rounds] = [0, 0, 0, 0];
    game.scores.forEach((row, round) => {
      const score = row[player];
      const average = averages[round];
      if (hasPlayed(score)) {
        earned += pointsFor(score, game.doubleBlank);
        rounds++;
      } else if (average !== null && isMissed(game, round, player)) {
        added += average;
        missed++;
      }
    });
    return { player, total: earned + added, missed, added, rounds };
  });
  const started = table.some((s) => s.rounds > 0);
  const ranks = (s: { rounds: number }) => !started || s.rounds > 0;
  const best = Math.min(...table.filter(ranks).map((s) => s.total));
  return table
    .sort((a, b) => Number(ranks(b)) - Number(ranks(a)) || a.total - b.total || a.player - b.player)
    .map((s) => ({
      player: s.player,
      total: s.total,
      missed: s.missed,
      added: s.added,
      leading: ranks(s) && s.total === best,
    }));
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
