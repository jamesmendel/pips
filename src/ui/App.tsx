import { useEffect, useRef, useState } from 'preact/hooks';
import { advance, endGame, setScore, type Game, type Score } from '../game/rules';
import { loadGame, saveGame } from '../game/storage';
import { createReader } from '../reader/registry';
import type { TileReader } from '../reader/types';
import { Check, toCheckTiles, type CheckTile } from './Check';
import { Round } from './Round';
import { Scan } from './Scan';
import { Scoreboard } from './Scoreboard';
import { Setup } from './Setup';
import { TypeScore } from './TypeScore';

export type Screen =
  | { at: 'setup' }
  | { at: 'round' }
  | { at: 'scores' }
  | { at: 'type' | 'scan' | 'check'; round: number; player: number; byHand?: boolean };

/** Screens live in the browser's history, so the phone's back button works. */
function useScreen() {
  const [screen, setScreen] = useState<Screen>({ at: 'setup' });
  const leaving = useRef(false);
  useEffect(() => {
    history.replaceState({ at: 'setup' }, '');
    const onPop = (e: PopStateEvent) => {
      leaving.current = false;
      setScreen((e.state as Screen | null) ?? { at: 'setup' });
    };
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
    /** Going back takes a moment, so a double tap must not go back twice. */
    back() {
      if (leaving.current) return;
      leaving.current = true;
      history.back();
    },
  };
}

/** A scan waiting to be checked. Never stored; a reload drops it. */
interface Draft {
  photo: ImageBitmap;
  tiles: CheckTile[];
}

export function App() {
  const [loaded] = useState(loadGame);
  const [game, setGame] = useState<Game | null>(loaded.status === 'ok' ? loaded.game : null);
  const [stored, setStored] = useState(true);
  const { screen, go, swap, back } = useScreen();
  const [draft, setDraft] = useState<Draft | null>(null);
  const reader = useRef<TileReader | null>(null);

  // The photo goes as soon as its check screen does.
  useEffect(() => {
    if (screen.at !== 'check' && draft) {
      draft.photo.close();
      setDraft(null);
    }
  }, [screen.at]);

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
          onEdit={(round, player) =>
            go({ at: game.scores[round][player]?.kind === 'tiles' ? 'check' : 'type', round, player })
          }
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
          onScan={(player) => go({ at: 'scan', round, player })}
          onType={(player) => go({ at: 'type', round, player })}
          onAddTiles={(player) => go({ at: 'check', round, player, byHand: true })}
          onSet={(player, score) => update(setScore(game, round, player, score))}
          onOpenTiles={(player) => go({ at: 'check', round, player })}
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
    if (screen.at === 'scan')
      return (
        <Scan
          key={`${round}-${player}`}
          name={game.players[player]}
          reader={(reader.current ??= createReader())}
          onResult={(photo, result) => {
            setDraft({ photo, tiles: toCheckTiles(result.tiles) });
            swap({ at: 'check', round, player });
          }}
          onType={() => swap({ at: 'type', round, player })}
          onAddTiles={() => swap({ at: 'check', round, player, byHand: true })}
          onCancel={back}
        />
      );

    if (screen.at === 'check') {
      const saved = game.scores[round][player];
      const savedTiles = saved?.kind === 'tiles' ? saved.tiles : [];
      return (
        <Check
          key={`${round}-${player}`}
          game={game}
          round={round}
          player={player}
          photo={draft?.photo ?? null}
          initial={draft?.tiles ?? savedTiles.map((tile) => ({ tile, reasons: [], checked: true }))}
          byHand={screen.byHand ?? false}
          onSave={save}
          onRetake={() => swap({ at: 'scan', round, player })}
          onType={() => swap({ at: 'type', round, player })}
          onCancel={back}
        />
      );
    }
    return (
      <TypeScore
        game={game}
        round={round}
        player={player}
        onSave={save}
        onAddTiles={() => swap({ at: 'check', round, player, byHand: true })}
        onCancel={back}
      />
    );
  }
}
