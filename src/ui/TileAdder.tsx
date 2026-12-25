import { useEffect, useRef, useState } from 'preact/hooks';
import type { Tile } from '../game/rules';
import { Domino } from './Domino';
import { KeysSwitch, Numbers, useKeys } from './Numbers';

interface Props {
  count: number;
  total: number;
  /** The last tile added since this opened, which Undo takes back. */
  last: Tile | null;
  /** Says so if the set can't have this tile here. */
  warning(tile: Tile): string | null;
  onAdd(tile: Tile): void;
  onUndo(): void;
  onDone(): void;
}

/** Adds tiles one after another: a half, the other half, Add. */
export function TileAdder({ count, total, last, warning, onAdd, onUndo, onDone }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [keys, switchKeys] = useKeys();
  const [a, setA] = useState<number | null>(null);
  const [b, setB] = useState<number | null>(null);
  useEffect(() => dialog.current?.showModal(), []);

  // Neither half starts at 0, so a stray tap can't add a double blank.
  const tile: Tile | null = a !== null && b !== null ? [a, b] : null;
  const problem = tile && warning(tile);
  const picking = a !== null || b !== null;
  const add = () => {
    if (!tile) return;
    onAdd(tile);
    setA(null);
    setB(null);
    // Ready for the next tile from a keyboard, too.
    dialog.current!.querySelector<HTMLButtonElement>('.numbers button')!.focus({ preventScroll: true });
  };

  return (
    <dialog
      ref={dialog}
      class="confirm editor adder"
      aria-label="Add tiles"
      onCancel={(e) => {
        e.preventDefault();
        onDone();
      }}
    >
      <div class="adder-head">
        <div class="adder-line">
          <p class="adder-total" aria-live="polite">{`${count} tile${count === 1 ? '' : 's'}, ${total} points`}</p>
          <KeysSwitch keys={keys} onSwitch={switchKeys} />
        </div>
        <div class="adder-line">
          <Domino tile={picking || !last ? [a ?? 0, b ?? 0] : last} />
          <p class={problem ? 'reason' : ''} role="status">
            {problem ?? (last && !picking ? `Added ${last[0]} and ${last[1]}` : tile ? 'Not added yet' : 'Pick both halves')}
          </p>
          {last && <button type="button" onClick={onUndo}>Undo</button>}
        </div>
      </div>
      <Numbers name="First number" value={a} keys={keys} onPick={setA} />
      <Numbers name="Second number" value={b} keys={keys} onPick={setB} />
      <div class="adder-actions">
        <button type="button" class="button main" disabled={!tile} onClick={add}>{tile ? `Add ${a} and ${b}` : 'Add'}</button>
        <button type="button" class="button quiet" onClick={onDone}>Done</button>
      </div>
    </dialog>
  );
}
