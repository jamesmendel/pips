import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { MAX_PLAYERS, MIN_PLAYERS, newGame, type DoubleBlank, type Game } from '../game/rules';
import { Confirm } from './Confirm';
import { Domino } from './Domino';
import { Icon } from './Icon';
import { listNames } from './words';

interface Props {
  saved: Game | null;
  unreadable: boolean;
  onStart(game: Game): void;
  onResume(): void;
}

export function Setup({ saved, unreadable, onStart, onResume }: Props) {
  const [names, setNames] = useState<string[]>(Array(MIN_PLAYERS).fill(''));
  const [doubleBlank, setDoubleBlank] = useState<DoubleBlank>(0);
  const [problem, setProblem] = useState('');
  const [replacement, setReplacement] = useState<Game | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const added = useRef(false);
  // Not useEffect: phones only open the keyboard if focus moves right after the tap.
  useLayoutEffect(() => {
    if (added.current) form.current!.querySelector<HTMLInputElement>(`#player-${names.length - 1}`)!.focus();
    added.current = false;
  }, [names.length]);
  const inProgress = saved !== null && !saved.finished;

  const start = (event: Event) => {
    event.preventDefault();
    try {
      const game = newGame(names, doubleBlank);
      setProblem('');
      if (inProgress) setReplacement(game);
      else onStart(game);
    } catch (error) {
      setProblem((error as Error).message);
    }
  };

  return (
    <main class="screen">
      <header class="masthead">
        <Domino tile={[12, 10]} />
        <h1>Pips!</h1>
      </header>

      {unreadable && (
        <p class="notice" role="alert">
          The saved game could not be read. Starting a new game replaces it.
        </p>
      )}

      {saved && inProgress && (
        <section class="sheet">
          <h2>{`Round ${saved.round + 1} is waiting`}</h2>
          <p>{listNames(saved.players)}</p>
          <button type="button" class="button main" onClick={onResume}>Resume game</button>
        </section>
      )}

      <form ref={form} class="sheet" onSubmit={start} noValidate>
        <h2>{saved ? 'Start a new game' : 'Who is playing?'}</h2>
        <div class="names">
          {names.map((name, i) => (
            <div class="name-row" key={i}>
              <label class="visually-hidden" for={`player-${i}`}>{`Player ${i + 1}`}</label>
              <input
                id={`player-${i}`}
                value={name}
                placeholder={`Player ${i + 1}`}
                autocomplete="off"
                autocapitalize="words"
                maxLength={24}
                onInput={(e) => setNames(names.map((n, j) => (j === i ? e.currentTarget.value : n)))}
              />
              {names.length > MIN_PLAYERS && (
                <button
                  type="button"
                  class="remove"
                  aria-label={`Remove player ${i + 1}`}
                  onClick={() => setNames(names.filter((_, j) => j !== i))}
                >
                  <Icon name="close" />
                </button>
              )}
            </div>
          ))}
        </div>
        {names.length < MAX_PLAYERS && (
          <button
            type="button"
            class="button quiet"
            onClick={() => {
              added.current = true;
              setNames([...names, '']);
            }}
          >
            Add player
          </button>
        )}

        <fieldset>
          <legend>The double blank counts as</legend>
          {([0, 50] as const).map((points) => (
            <label class="choice" key={points}>
              <input
                type="radio"
                name="double-blank"
                checked={doubleBlank === points}
                onChange={() => setDoubleBlank(points)}
              />
              <span>{points} points</span>
            </label>
          ))}
        </fieldset>

        {problem && <p class="notice" role="alert">{problem}</p>}
        <button type="submit" class={`button ${inProgress ? 'quiet' : 'main'}`}>Start game</button>
      </form>

      {saved && !inProgress && (
        <section class="last-game">
          <div>
            <h2>Your last game</h2>
            <p>{listNames(saved.players)}</p>
          </div>
          <button type="button" class="button on-felt" onClick={onResume}>See the scores</button>
        </section>
      )}

      {replacement && saved && (
        <Confirm
          question="Replace the game in progress?"
          detail={`The scores for ${listNames(saved.players)} will be deleted.`}
          yes="Replace it"
          no="Keep the old game"
          onYes={() => onStart(replacement)}
          onNo={() => setReplacement(null)}
        />
      )}
    </main>
  );
}
