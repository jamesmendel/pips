import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { hasPlayed, pointsFor, type Game, type Score } from '../game/rules';

interface Props {
  game: Game;
  round: number;
  player: number;
  onSave(score: Score): void;
  onAddTiles(): void;
  onCancel(): void;
}

/** All 91 tiles in one hand add up to 1092, or 1142 with a 50-point double blank. */
const MOST = 1142;

export function TypeScore({ game, round, player, onSave, onAddTiles, onCancel }: Props) {
  const current = game.scores[round][player];
  const [text, setText] = useState(hasPlayed(current) ? String(pointsFor(current, game.doubleBlank)) : '');
  const points = /^\d+$/.test(text.trim()) ? Number(text) : NaN;
  const valid = points <= MOST;
  const box = useRef<HTMLInputElement>(null);
  // Not useEffect: phones only open the keyboard if focus moves right after the tap.
  useLayoutEffect(() => box.current!.focus({ preventScroll: true }), []);

  return (
    <main class="screen">
      <h1>{game.players[player]}</h1>
      <form
        class="sheet"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onSave({ kind: 'typed', points });
        }}
      >
        {/* Up here, because the keyboard covers the lower half of the screen. */}
        <div class="points-head">
          <label class="points-label" for="points">Points</label>
          <button type="button" onClick={onAddTiles}>Add tiles instead</button>
        </div>
        <input
          ref={box}
          id="points"
          class="points"
          inputMode="numeric"
          autocomplete="off"
          value={text}
          onInput={(e) => setText(e.currentTarget.value)}
          onFocus={(e) => e.currentTarget.select()}
        />
        <p>{`Left in hand at the end of round ${round + 1}.`}</p>
        <button type="submit" class="button main" disabled={!valid}>{valid ? `Save ${points}` : 'Save'}</button>
        <div class="sheet-links">
          {current?.kind !== 'skipped' && (
            <button type="button" onClick={() => onSave({ kind: 'skipped' })}>Sat out this round</button>
          )}
          <button type="button" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </main>
  );
}
