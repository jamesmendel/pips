import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Tile } from '../game/rules';
import type { ReviewReason } from '../reader/types';
import type { CheckTile } from './Check';
import { Domino } from './Domino';
import { Icon } from './Icon';

const REASONS: Record<ReviewReason, string> = {
  'unclear-count': 'The number of pips is unclear.',
  'unknown-layout': "The pips don't form a known pattern.",
  'colour-mismatch': "The pip colour doesn't match the number.",
  'partly-hidden': 'Part of the tile is hidden.',
};

interface Props {
  /** Changes when a different tile comes into view. */
  id: number | 'new';
  /** Null when adding a tile the scan missed. */
  tile: CheckTile | null;
  photo: ImageBitmap | null;
  /** Where this tile comes among those being gone through. */
  place?: { at: number; of: number; marked: boolean };
  onSave(tile: Tile): void;
  onRemove?(): void;
  /** Moves without accepting the tile, but keeps a number that was changed. */
  onStep?(by: -1 | 1, changed: Tile | null): void;
  onClose(): void;
}

export function TileEditor(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog
      ref={dialog}
      class="confirm editor"
      aria-label={props.tile ? 'Check tile' : 'Add tile'}
      onCancel={(e) => {
        e.preventDefault();
        props.onClose();
      }}
    >
      <Editor key={props.id} {...props} />
    </dialog>
  );
}

function Editor({ tile, photo, place, onSave, onRemove, onStep, onClose }: Props) {
  const accept = useRef<HTMLButtonElement>(null);
  const [[a, b], setValues] = useState<Tile>(tile?.tile ?? [0, 0]);
  const changed = tile !== null && (a !== tile.tile[0] || b !== tile.tile[1]);
  const canStep = (by: -1 | 1) => place !== undefined && place.at + by >= 0 && place.at + by < place.of;
  const step = (by: -1 | 1) => canStep(by) && onStep?.(by, changed ? [a, b] : null);

  useEffect(() => accept.current?.focus({ preventScroll: true }), []);
  // Not useEffect, which would miss a key pressed just after the last one.
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  return (
    <>
      {place && place.of > 1 && (
        <div class="editor-steps">
          <button type="button" aria-label="Previous tile" disabled={!canStep(-1)} onClick={() => step(-1)}><Icon name="left" /></button>
          <p aria-live="polite">
            {place.marked ? `${place.at + 1} of ${place.of} to check` : `Tile ${place.at + 1} of ${place.of}`}
          </p>
          <button type="button" aria-label="Next tile" disabled={!canStep(1)} onClick={() => step(1)}><Icon name="right" /></button>
        </div>
      )}
      <div class="editor-views">
        {photo && tile?.corners && <Closeup photo={photo} corners={tile.corners} />}
        <Domino tile={[a, b]} upright />
      </div>
      {tile && !tile.checked && tile.reasons.map((r) => <p class="reason" key={r}>{REASONS[r]}</p>)}
      <Numbers name="First number" value={a} onPick={(v) => setValues([v, b])} />
      <Numbers name="Second number" value={b} onPick={(v) => setValues([a, v])} />
      <button ref={accept} type="button" class="button main" autofocus onClick={() => onSave([a, b])}>
        {!tile ? `Add ${a} and ${b}` : changed ? 'Save tile' : 'Looks right'}
      </button>
      <div class="sheet-links">
        {tile && <button type="button" onClick={onRemove}>Remove tile</button>}
        <button type="button" onClick={onClose}>{tile ? 'Close' : 'Cancel'}</button>
      </div>
    </>
  );
}

function Numbers({ name, value, onPick }: { name: string; value: number; onPick(v: number): void }) {
  return (
    <div role="group" aria-label={name} class="numbers">
      {Array.from({ length: 13 }, (_, v) => (
        <button type="button" key={v} aria-pressed={v === value} onClick={() => onPick(v)}>{v}</button>
      ))}
    </div>
  );
}

/** The tile cut from the photo and turned upright, to compare with the drawing. */
function Closeup({ photo, corners }: { photo: ImageBitmap; corners: NonNullable<CheckTile['corners']> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!;
    const [c0, c1, c2, c3] = corners;
    const across = Math.hypot(c1.x - c0.x, c1.y - c0.y);
    const turn = Math.atan2(c1.y - c0.y, c1.x - c0.x);
    const middle = { x: (c0.x + c1.x + c2.x + c3.x) / 4, y: (c0.y + c1.y + c2.y + c3.y) / 4 };
    // Cut out a small square first: Safari smears a large photo drawn at an angle.
    const side = Math.ceil(across * 2.6);
    const cut = document.createElement('canvas');
    cut.width = cut.height = side;
    cut.getContext('2d')!.drawImage(photo, Math.round(side / 2 - middle.x), Math.round(side / 2 - middle.y));
    ctx.translate(120, 220);
    ctx.scale(200 / across, 200 / across);
    ctx.rotate(-turn);
    ctx.drawImage(cut, -side / 2, -side / 2);
  }, []);
  return <canvas ref={canvas} width={240} height={440} role="img" aria-label="This tile in the photo" />;
}
