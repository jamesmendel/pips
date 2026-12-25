import { MAX_PLAYERS, MIN_PLAYERS, ROUNDS, type Game, type Score } from './rules';

/** The app's first name. Changing it would lose games in progress. */
const KEY = 'pipcounter.game';

export type Loaded = { status: 'none' } | { status: 'ok'; game: Game } | { status: 'unreadable' };

export function loadGame(): Loaded {
  let text: string | null;
  try {
    text = localStorage.getItem(KEY);
  } catch {
    return { status: 'none' }; // Storage is switched off, so nothing was ever saved.
  }
  if (text === null) return { status: 'none' };
  try {
    const game: unknown = JSON.parse(text);
    return isGame(game) ? { status: 'ok', game } : { status: 'unreadable' };
  } catch {
    return { status: 'unreadable' };
  }
}

/** False if the browser refused, for example in private mode or when full. */
export function saveGame(game: Game): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(game));
    return true;
  } catch {
    return false;
  }
}

/** How halves are shown when picking a tile by hand. */
export type Keys = 'pips' | 'numbers';
const KEYS = 'pips.keys';

export function loadKeys(): Keys {
  try {
    return localStorage.getItem(KEYS) === 'numbers' ? 'numbers' : 'pips';
  } catch {
    return 'pips';
  }
}

export function saveKeys(keys: Keys): void {
  try {
    localStorage.setItem(KEYS, keys);
  } catch {
    // It still holds until the page closes.
  }
}

const isWhole = (v: unknown, max: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;

function isScore(v: unknown): v is Score {
  if (typeof v !== 'object' || v === null) return false;
  const s = v as Record<string, unknown>;
  if (s.kind === 'out' || s.kind === 'skipped') return true;
  if (s.kind === 'typed') return isWhole(s.points, Number.MAX_SAFE_INTEGER);
  return (
    s.kind === 'tiles' &&
    Array.isArray(s.tiles) &&
    s.tiles.every((t) => Array.isArray(t) && t.length === 2 && t.every((n) => isWhole(n, 12)))
  );
}

function isGame(v: unknown): v is Game {
  if (typeof v !== 'object' || v === null) return false;
  const g = v as Record<string, unknown>;
  const { players, scores } = g;
  return (
    g.version === 1 &&
    Array.isArray(players) &&
    players.length >= MIN_PLAYERS &&
    players.length <= MAX_PLAYERS &&
    players.every((n) => typeof n === 'string') &&
    (g.doubleBlank === 0 || g.doubleBlank === 50) &&
    isWhole(g.round, ROUNDS - 1) &&
    typeof g.finished === 'boolean' &&
    Array.isArray(scores) &&
    scores.length === ROUNDS &&
    scores.every((row) => Array.isArray(row) && row.length === players.length && row.every((s) => s === null || isScore(s)))
  );
}
