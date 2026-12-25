import { useState } from 'preact/hooks';
import { ROUNDS, canAdvance, engineFor, hasPlayed, pointsFor, type Game, type Score } from '../game/rules';
import { Domino } from './Domino';

interface Props {
  game: Game;
  onScan(player: number): void;
  onType(player: number): void;
  /** Null clears the score. */
  onSet(player: number, score: Score | null): void;
  onOpenTiles(player: number): void;
  onNext(): void;
  onScores(): void;
}

export function Round({ game, onScan, onType, onSet, onOpenTiles, onNext, onScores }: Props) {
  const [open, setOpen] = useState<number | null>(null);
  const engine = engineFor(game.round);
  const isLast = game.round === ROUNDS - 1;
  const row = game.scores[game.round];

  return (
    <main class="screen">
      <header class="round-head">
        <div>
          <h1>{`Round ${game.round + 1} of ${ROUNDS}`}</h1>
          <button type="button" class="button on-felt" onClick={onScores}>Scores</button>
        </div>
        <Domino tile={[engine, engine]} label={`Engine: double ${engine}`} />
      </header>

      {game.round === 0 && row.every((s) => s === null) && (
        <p class="guidance">Scan each hand, or tap a name for other ways to score.</p>
      )}

      <ul class="players">
        {game.players.map((name, player) => {
          const score = row[player];
          const isOpen = open === player;
          const toggle = () => setOpen(isOpen ? null : player);
          const set = (next: Score | null) => {
            setOpen(null);
            onSet(player, next);
          };
          return (
            <li key={player}>
              {score === null ? (
                <div class="player-tile">
                  <button type="button" class="player-name" aria-label={`Options for ${name}`} aria-expanded={isOpen} onClick={toggle}>
                    {name}
                  </button>
                  <span class="bar" />
                  <button type="button" class="player-scan" aria-label={`Scan ${name}'s tiles`} onClick={() => onScan(player)}>
                    Scan
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  class={`player-tile ${hasPlayed(score) ? '' : 'away'}`}
                  aria-label={
                    hasPlayed(score)
                      ? `Change ${name}'s score, ${pointsFor(score, game.doubleBlank)}`
                      : `Change ${name}, sitting out`
                  }
                  aria-expanded={isOpen}
                  onClick={toggle}
                >
                  <span class="player-name">{name}</span>
                  <span class="bar" />
                  <span class="player-score">
                    {hasPlayed(score) ? <strong>{pointsFor(score, game.doubleBlank)}</strong> : <span>Sitting out</span>}
                    {score.kind === 'out' && <small>empty hand</small>}
                  </span>
                </button>
              )}
              {isOpen && (
                <div class="player-options" role="group" aria-label={`Options for ${name}`}>
                  {score?.kind === 'skipped' ? (
                    <button type="button" onClick={() => set(null)}>Bring back</button>
                  ) : (
                    <>
                      {score && <button type="button" onClick={() => onScan(player)}>Scan again</button>}
                      {score?.kind === 'tiles' && (
                        <button type="button" onClick={() => onOpenTiles(player)}>Edit tiles</button>
                      )}
                      <button type="button" onClick={() => onType(player)}>Type score</button>
                      {score?.kind !== 'out' && (
                        <button type="button" onClick={() => set({ kind: 'out' })}>
                          Empty hand
                          <small>scores 0</small>
                        </button>
                      )}
                      <button type="button" onClick={() => set({ kind: 'skipped' })}>
                        Sitting out
                        <small>until brought back</small>
                      </button>
                      {score && <button type="button" onClick={() => set(null)}>Clear score</button>}
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        class="button main"
        disabled={!canAdvance(game)}
        onClick={() => {
          setOpen(null);
          onNext();
          window.scrollTo(0, 0);
        }}
      >
        {isLast ? 'Finish game' : 'Next round'}
      </button>
    </main>
  );
}
