import { useEffect, useRef, useState } from 'preact/hooks';
import type { Tile } from '../game/rules';
import type { ReviewReason } from '../reader/types';
import type { CheckTile } from './Check';
import { Domino } from './Domino';

const REASONS: Record<ReviewReason, string> = {
  'unclear-count': 'The number of pips is unclear.',
  'unknown-layout': "The pips don't form a known pattern.",
  'colour-mismatch': "The pip colour doesn't match the number.",
  'partly-hidden': 'Part of the tile is hidden.',
};

interface Props {
  /** Null when adding a tile the scan missed. */
  tile: CheckTile | null;
  photo: ImageBitmap | null;
  onSave(tile: Tile): void;
  onRemove(): void;
  onClose(): void;
}

export function TileEditor({ tile, photo, onSave, onRemove, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [[a, b], setValues] = useState<Tile>(tile?.tile ?? [0, 0]);
  useEffect(() => dialog.current?.showModal(), []);
  const changed = tile !== null && (a !== tile.tile[0] || b !== tile.tile[1]);

  return (
    <dialog
      ref={dialog}
      class="confirm editor"
      aria-label={tile ? 'Check tile' : 'Add tile'}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div class="editor-views">
        {photo && tile?.corners && <Closeup photo={photo} corners={tile.corners} />}
        <Domino tile={[a, b]} upright />
      </div>
      {tile && !tile.checked && tile.reasons.map((r) => <p class="reason" key={r}>{REASONS[r]}</p>)}
      <Numbers name="First number" value={a} onPick={(v) => setValues([v, b])} />
      <Numbers name="Second number" value={b} onPick={(v) => setValues([a, v])} />
      <button type="button" class="button main" autofocus onClick={() => onSave([a, b])}>
        {!tile ? `Add ${a} and ${b}` : changed ? 'Save tile' : 'Looks right'}
      </button>
      <div class="editor-more">
        {tile && <button type="button" onClick={onRemove}>Remove tile</button>}
        <button type="button" onClick={onClose}>Cancel</button>
      </div>
    </dialog>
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
