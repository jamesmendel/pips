import { useState } from 'preact/hooks';
import { ROUNDS, canAdvance, engineFor, hasPlayed, pointsFor, type Game, type Score } from '../game/rules';
import { Domino } from './Domino';
import { Icon } from './Icon';

interface Props {
  game: Game;
  onScan(player: number): void;
  onType(player: number): void;
  onAddTiles(player: number): void;
  /** Null clears the score. */
  onSet(player: number, score: Score | null): void;
  onOpenTiles(player: number): void;
  onNext(): void;
  onScores(): void;
}

export function Round({ game, onScan, onType, onAddTiles, onSet, onOpenTiles, onNext, onScores }: Props) {
  const [open, setOpen] = useState<number | null>(null);
  const engine = engineFor(game.round);
  const isLast = game.round === ROUNDS - 1;
  const row = game.scores[game.round];
  const nextUp = row.indexOf(null);

  return (
    <main class="screen round">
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
                    <Icon name="right" />
                  </button>
                  <span class="bar" />
                  <button type="button" class={`player-scan ${player === nextUp ? 'next' : ''}`} aria-label={`Scan ${name}'s tiles`} onClick={() => onScan(player)}>
                    <Icon name="camera" />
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
                  <span class="player-name">
                    {name}
                    <Icon name="right" />
                  </span>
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
                    <button type="button" onClick={() => set(null)}><Icon name="play" /><span>Bring back</span></button>
                  ) : (
                    <>
                      {score && <button type="button" onClick={() => onScan(player)}><Icon name="camera" /><span>Scan again</span></button>}
                      {score?.kind === 'tiles' ? (
                        <button type="button" onClick={() => onOpenTiles(player)}><Icon name="edit" /><span>Edit tiles</span></button>
                      ) : (
                        <button type="button" onClick={() => onAddTiles(player)}><Icon name="plus" /><span>Add tiles</span></button>
                      )}
                      <button type="button" onClick={() => onType(player)}><Icon name="number" /><span>Type score</span></button>
                      {score?.kind !== 'out' && (
                        <button type="button" onClick={() => set({ kind: 'out' })}>
                          <Icon name="hand" />
                          <span>Empty hand<small>scores 0</small></span>
                        </button>
                      )}
                      <button type="button" onClick={() => set({ kind: 'skipped' })}>
                        <Icon name="pause" />
                        <span>Sitting out<small>until back</small></span>
                      </button>
                      {score && <button type="button" onClick={() => set(null)}><Icon name="clear" /><span>Clear score</span></button>}
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {/* Kept in reach once the round is done, however many players there are. */}
      <div class={canAdvance(game) ? 'save-bar' : ''}>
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
      </div>
    </main>
  );
}
