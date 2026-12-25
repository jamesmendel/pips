import { useState } from 'preact/hooks';
import { ROUNDS, canAdvance, engineFor, pointsFor, type Game } from '../game/rules';
import { Domino } from './Domino';

interface Props {
  game: Game;
  onScan(player: number): void;
  onType(player: number): void;
  onOut(player: number): void;
  onOpenTiles(player: number): void;
  onNext(): void;
  onScores(): void;
}

export function Round({ game, onScan, onType, onOut, onOpenTiles, onNext, onScores }: Props) {
  const [open, setOpen] = useState<number | null>(null);
  const engine = engineFor(game.round);
  const isLast = game.round === ROUNDS - 1;

  return (
    <main class="screen">
      <header class="round-head">
        <div>
          <h1>{`Round ${game.round + 1} of ${ROUNDS}`}</h1>
          <button type="button" class="button on-felt" onClick={onScores}>Scores</button>
        </div>
        <Domino tile={[engine, engine]} label={`Engine: double ${engine}`} />
      </header>

      <ul class="players">
        {game.players.map((name, player) => {
          const score = game.scores[game.round][player];
          const points = score && pointsFor(score, game.doubleBlank);
          return (
            <li class={`player ${score ? 'scored' : ''}`} key={player}>
              <div class="player-tile">
                <span class="player-name">{name}</span>
                <span class="bar" />
                {score ? (
                  <button
                    type="button"
                    class="player-score"
                    aria-label={`Change ${name}'s score, ${points}`}
                    aria-expanded={open === player}
                    onClick={() => setOpen(open === player ? null : player)}
                  >
                    <strong>{points}</strong>
                    <small>{score.kind === 'out' ? 'went out' : 'change'}</small>
                  </button>
                ) : (
                  <button type="button" class="player-scan" aria-label={`Scan ${name}'s tiles`} onClick={() => onScan(player)}>
                    Scan
                  </button>
                )}
              </div>
              {(!score || open === player) && (
                <div class="player-more">
                  {score && (
                    <button type="button" aria-label={`Scan ${name}'s tiles again`} onClick={() => onScan(player)}>Scan again</button>
                  )}
                  {score?.kind === 'tiles' && (
                    <button type="button" aria-label={`Edit ${name}'s tiles`} onClick={() => onOpenTiles(player)}>Edit tiles</button>
                  )}
                  <button type="button" aria-label={`Type a score for ${name}`} onClick={() => onType(player)}>Type score</button>
                  {score?.kind !== 'out' && (
                    <button
                      type="button"
                      aria-label={`${name} went out`}
                      onClick={() => {
                        setOpen(null);
                        onOut(player);
                      }}
                    >
                      Went out
                    </button>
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
