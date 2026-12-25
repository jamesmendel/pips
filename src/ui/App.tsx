import { useEffect, useState } from 'preact/hooks';
import { advance, endGame, setScore, type Game, type Score } from '../game/rules';
import { loadGame, saveGame } from '../game/storage';
import { Round } from './Round';
import { Scoreboard } from './Scoreboard';
import { Setup } from './Setup';
import { TypeScore } from './TypeScore';

export type Screen =
  | { at: 'setup' }
  | { at: 'round' }
  | { at: 'scores' }
  | { at: 'type' | 'scan' | 'check'; round: number; player: number };

/** Screens live in the browser's history, so the phone's back button works. */
function useScreen() {
  const [screen, setScreen] = useState<Screen>({ at: 'setup' });
  useEffect(() => {
    history.replaceState({ at: 'setup' }, '');
    const onPop = (e: PopStateEvent) => setScreen((e.state as Screen | null) ?? { at: 'setup' });
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);
  return {
    screen,
    go(next: Screen) {
      history.pushState(next, '');
      setScreen(next);
      scrollTo(0, 0);
    },
    /** Moves on without leaving the current screen behind the back button. */
    swap(next: Screen) {
      history.replaceState(next, '');
      setScreen(next);
      scrollTo(0, 0);
    },
    back: () => history.back(),
  };
}

export function App() {
  const [loaded] = useState(loadGame);
  const [game, setGame] = useState<Game | null>(loaded.status === 'ok' ? loaded.game : null);
  const [stored, setStored] = useState(true);
  const { screen, go, back } = useScreen();

  const update = (next: Game) => {
    setGame(next);
    setStored(saveGame(next));
  };

  return (
    <>
      {!stored && (
        <p class="notice banner" role="alert">
          This browser is not saving the game. It will be lost if you close the page.
        </p>
      )}
      {content()}
    </>
  );

  function content() {
    if (!game || screen.at === 'setup')
      return (
        <Setup
          saved={game}
          unreadable={loaded.status === 'unreadable' && !game}
          onStart={(next) => {
            update(next);
            go({ at: 'round' });
          }}
          onResume={() => go({ at: game?.finished ? 'scores' : 'round' })}
        />
      );

    if (screen.at === 'scores' || (screen.at === 'round' && game.finished))
      return (
        <Scoreboard
          game={game}
          onEdit={(round, player) => go({ at: 'type', round, player })}
          onBack={() => go({ at: 'round' })}
          onEnd={() => update(endGame(game))}
          onNewGame={() => go({ at: 'setup' })}
        />
      );

    if (screen.at === 'round') {
      const { round } = game;
      return (
        <Round
          game={game}
          onScan={(player) => go({ at: 'type', round, player })}
          onType={(player) => go({ at: 'type', round, player })}
          onOut={(player) => update(setScore(game, round, player, { kind: 'out' }))}
          onOpenTiles={(player) => go({ at: 'type', round, player })}
          onNext={() => update(advance(game))}
          onScores={() => go({ at: 'scores' })}
        />
      );
    }

    const { round, player } = screen;
    const save = (score: Score) => {
      update(setScore(game, round, player, score));
      back();
    };
    return <TypeScore game={game} round={round} player={player} onSave={save} onCancel={back} />;
  }
}
