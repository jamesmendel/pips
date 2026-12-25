import { useState } from 'preact/hooks';
import { engineFor, hasPlayed, isMissed, pointsFor, roundAverage, standings, type Game } from '../game/rules';
import { Confirm } from './Confirm';
import { listNames } from './words';

interface Props {
  game: Game;
  onEdit(round: number, player: number): void;
  onBack(): void;
  onEnd(): void;
  onNewGame(): void;
}

export function Scoreboard({ game, onEdit, onBack, onEnd, onNewGame }: Props) {
  const [ending, setEnding] = useState(false);
  const table = standings(game);
  const leaders = table.filter((s) => s.leading).map((s) => game.players[s.player]);
  const result = leaders.length > 1 ? `${listNames(leaders)} tie` : `${leaders[0]} wins`;
  const played = game.scores.map((row, round) => ({ row, round })).filter(({ row }) => row.some((s) => s !== null));

  return (
    <main class="screen">
      <h1>{game.finished ? result : 'Scores'}</h1>
      <ol class="players standings">
        {table.map(({ player, total, missed, added, leading }) => (
          <li class={`player-tile ${leading && game.finished ? 'leading' : ''}`} key={player}>
            <span class="player-name">
              {game.players[player]}
              {leading && played.length > 0 && <small>{game.finished ? 'lowest total' : 'in the lead'}</small>}
              {missed > 0 && <small>{`${added} added for ${missed} missed round${missed > 1 ? 's' : ''}`}</small>}
            </span>
            <span class="bar" />
            <strong class="total" data-testid={`total-${game.players[player]}`}>{total}</strong>
          </li>
        ))}
      </ol>

      {played.length > 0 && (
        <section class="sheet">
          <h2>Round by round</h2>
          <p>
            Tap a score to change it.
            {table.some((s) => s.missed > 0) &&
              ' A dash is a missed round. It counts as the average of the players who played that round.'}
          </p>
          <div class="table-scroll" tabIndex={0} role="region" aria-label="Round by round scores">
            <table>
              <thead>
                <tr>
                  <th scope="col">Engine</th>
                  {game.players.map((name) => (
                    <th scope="col" key={name}><span>{name}</span></th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {played.map(({ row, round }) => (
                  <tr key={round}>
                    <th scope="row">{engineFor(round)}</th>
                    {row.map((score, player) => {
                      const missed = isMissed(game, round, player);
                      const points = hasPlayed(score) ? pointsFor(score, game.doubleBlank) : null;
                      const meaning = missed ? `sat out, counted as ${roundAverage(game, round) ?? 0}` : points;
                      return (
                        <td key={player}>
                          {(score || missed) && (
                            <button
                              type="button"
                              aria-label={`${game.players[player]}, round ${round + 1}: ${meaning}`}
                              onClick={() => onEdit(round, player)}
                            >
                              {missed ? '–' : points}
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {game.finished ? (
        <button type="button" class="button on-felt" onClick={onNewGame}>New game</button>
      ) : (
        <>
          <button type="button" class="button on-felt" onClick={() => setEnding(true)}>End game</button>
          <div class="save-bar">
            <button type="button" class="button main" onClick={onBack}>{`Back to round ${game.round + 1}`}</button>
          </div>
        </>
      )}
      {ending && (
        <Confirm
          question="End the game now?"
          detail="The lowest total so far wins. You can still correct scores."
          yes="End it now"
          no="Keep playing"
          onYes={() => {
            setEnding(false);
            onEnd();
            window.scrollTo(0, 0); // To the winner.
          }}
          onNo={() => setEnding(false)}
        />
      )}
    </main>
  );
}
