import { useEffect, useRef, useState } from 'preact/hooks';
import { duplicateTiles, pointsFor, type Duplicate, type Game, type Score, type Tile } from '../game/rules';
import type { DetectedTile, Point, ReviewReason } from '../reader/types';
import { Domino } from './Domino';
import { Icon } from './Icon';
import { TileAdder } from './TileAdder';
import { TileEditor } from './TileEditor';

export type CheckTile = {
  tile: Tile;
  /** Where it is in the photo; missing for tiles added by hand. */
  corners?: DetectedTile['corners'];
  reasons: ReviewReason[];
  checked: boolean;
};

export function toCheckTiles(tiles: DetectedTile[]): CheckTile[] {
  return tiles.map(({ halves: [a, b], corners, needsReview }) => ({
    tile: [a.value, b.value],
    corners,
    reasons: [...new Set([...a.reasons, ...b.reasons])],
    checked: !needsReview,
  }));
}

interface Props {
  game: Game;
  round: number;
  player: number;
  photo: ImageBitmap | null;
  initial: CheckTile[];
  /** Opens ready to add tiles, without a scan. */
  byHand: boolean;
  onSave(score: Score): void;
  onRetake(): void;
  onType(): void;
  onCancel(): void;
}

type Item = CheckTile & { id: number };

/** The tiles being gone through, and the one in view. `marked` lists only those that needed checking. */
interface Review {
  ids: number[];
  at: number;
  marked: boolean;
}

export function Check({ game, round, player, photo, initial, byHand, onSave, onRetake, onType, onCancel }: Props) {
  const [tiles, setTiles] = useState<Item[]>(() => initial.map((t, id) => ({ ...t, id })));
  const nextId = useRef(initial.length);
  const [adding, setAdding] = useState(byHand);
  /** Added since the adder opened, so Undo leaves the rest alone. */
  const [added, setAdded] = useState<number[]>([]);
  const [review, setReview] = useState<Review | null>(null);
  const values = tiles.map((t) => t.tile);
  const total = pointsFor({ kind: 'tiles', tiles: values }, game.doubleBlank);
  const unchecked = tiles.filter((t) => !t.checked).length;
  const duplicates = duplicateTiles(game, round, player, values);
  const inView = review && tiles.find((t) => t.id === review.ids[review.at])!;

  const explain = ({ tile: [a, b], where }: Duplicate) =>
    where === 'this-scan'
      ? `${a} and ${b} appears twice, but a set has only one.`
      : `${a} and ${b} is already in ${game.players[where]}'s hand this round.`;

  const open = (id: number) => {
    const marked = !tiles.find((t) => t.id === id)!.checked;
    const ids = tiles.filter((t) => !marked || !t.checked).map((t) => t.id);
    setReview({ ids, at: ids.indexOf(id), marked });
  };
  const correct = (id: number, tile: Tile) => tiles.map((t) => (t.id === id ? { ...t, tile, checked: true } : t));
  /** Moves to the next tile still to be checked, starting again from the first, or closes. */
  const carryOn = (left: Item[], { ids, marked }: Review, from: number) => {
    const isLeft = (id: number) => left.some((t) => t.id === id && !t.checked);
    const next = [...ids.slice(from), ...ids.slice(0, from)].find(isLeft);
    setTiles(left);
    setReview(marked && next !== undefined ? { ids, at: ids.indexOf(next), marked } : null);
  };

  return (
    <main class="screen check">
      <h1>{`${game.players[player]}'s tiles, round ${round + 1}`}</h1>

      <section class="evidence">
        {photo && <Photo photo={photo} tiles={tiles} onPick={(i) => open(tiles[i].id)} />}
        <div class="evidence-foot">
          {tiles.length > 0 && <p>{`${tiles.length} tile${tiles.length > 1 ? 's' : ''}${photo ? ' found' : ''}`}</p>}
          {!byHand && <button type="button" class="button on-felt" onClick={onRetake}>Retake</button>}
        </div>
      </section>

      <section class="reading-list">
        {unchecked > 0 && (
          <button type="button" class="button main" onClick={() => open(tiles.find((t) => !t.checked)!.id)}>
            {unchecked === 1 ? 'Check the marked tile' : `Check ${unchecked} marked tiles`}
          </button>
        )}
        {tiles.length === 0 && (
          <div class="sheet">
            <h2>No tiles found</h2>
            <p>Try again from straight above, closer and in better light. You can also add tiles by hand or type the score.</p>
            <button type="button" class="button quiet" onClick={onType}>Type score</button>
          </div>
        )}
        {duplicates.map((d, i) => <p class="notice" key={i}>{explain(d)}</p>)}
        <ul class="hand">
          {tiles.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                class={t.checked ? '' : 'doubtful'}
                aria-label={`Tile ${t.tile[0]} and ${t.tile[1]}${t.checked ? '' : ', please check'}`}
                onClick={() => open(t.id)}
              >
                <Domino tile={t.tile} />
                <span>
                  {!t.checked && <Icon name="warning" />}
                  {t.tile[0]} + {t.tile[1]}
                </span>
              </button>
            </li>
          ))}
          <li>
            <button type="button" class="add" onClick={() => setAdding(true)}>Add tiles</button>
          </li>
        </ul>
      </section>

      {tiles.length > 0 && (
        <div class="save-bar">
          <button
            type="button"
            class={`button ${unchecked ? 'on-felt' : 'main'}`}
            onClick={() => onSave({ kind: 'tiles', tiles: values })}
          >
            {`Save ${total}${unchecked ? ` (${unchecked} unchecked)` : ''}`}
          </button>
        </div>
      )}

      {adding && (
        <TileAdder
          count={tiles.length}
          total={total}
          last={tiles.find((t) => t.id === added[added.length - 1])?.tile ?? null}
          warning={(tile) => {
            const found = duplicateTiles(game, round, player, [...values, tile]).find((d) => d.tile === tile);
            if (!found) return null;
            return found.where === 'this-scan' ? `${tile[0]} and ${tile[1]} is already in this hand.` : explain(found);
          }}
          onAdd={(tile) => {
            const id = nextId.current++;
            setTiles([...tiles, { id, tile, reasons: [], checked: true }]);
            setAdded([...added, id]);
          }}
          onUndo={() => {
            setTiles(tiles.filter((t) => t.id !== added[added.length - 1]));
            setAdded(added.slice(0, -1));
          }}
          onDone={() => {
            if (byHand && tiles.length === 0) return onCancel();
            setAdding(false);
            setAdded([]);
          }}
        />
      )}
      {review && inView && (
        <TileEditor
          id={inView.id}
          tile={inView}
          photo={photo}
          place={{ at: review.at, of: review.ids.length, marked: review.marked }}
          onSave={(tile) => carryOn(correct(inView.id, tile), review, review.at + 1)}
          onRemove={() =>
            carryOn(
              tiles.filter((t) => t !== inView),
              { ...review, ids: review.ids.filter((id) => id !== inView.id) },
              review.at,
            )
          }
          onStep={(by, changed) => {
            if (changed) setTiles(correct(inView.id, changed));
            setReview({ ...review, at: review.at + by });
          }}
          onClose={() => setReview(null)}
        />
      )}
    </main>
  );
}

const centre = (points: Point[]): Point => ({
  x: points.reduce((s, p) => s + p.x, 0) / points.length,
  y: points.reduce((s, p) => s + p.y, 0) / points.length,
});

/** The photo with every tile outlined. The list below it does the same job for keyboards and screen readers. */
function Photo({ photo, tiles, onPick }: { photo: ImageBitmap; tiles: CheckTile[]; onPick(i: number): void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shrink = Math.min(1, 1600 / Math.max(photo.width, photo.height));
  const [width, height] = [Math.round(photo.width * shrink), Math.round(photo.height * shrink)];
  useEffect(() => canvas.current!.getContext('2d')!.drawImage(photo, 0, 0, width, height), [photo]);

  return (
    <div class="photo" data-testid="photo">
      <div class="photo-frame">
        <canvas ref={canvas} width={width} height={height} />
      <svg viewBox={`0 0 ${photo.width} ${photo.height}`} aria-hidden="true">
        {tiles.map(({ tile, corners, checked }, i) => {
          if (!corners) return null;
          const [c0, c1, c2, c3] = corners;
          const size = Math.hypot(c1.x - c0.x, c1.y - c0.y);
          const [first, second] = [centre([c0, c1]), centre([c2, c3])];
          const sideways = Math.abs(first.x - second.x) > Math.abs(first.y - second.y);
          const inOrder = sideways ? first.x < second.x : first.y < second.y;
          const [a, b] = inOrder ? tile : [tile[1], tile[0]];
          const label = `${a}|${b}`;
          const mark = checked ? 0 : size * 0.42; // Room for the warning sign.
          const width = size * (0.26 * label.length + 0.2) + mark;
          const middle = centre(corners);
          const points = corners.map((c) => `${c.x},${c.y}`).join(' ');
          return (
            <g key={i} class={checked ? '' : 'doubtful'} onClick={() => onPick(i)}>
              <polygon points={points} class="casing" stroke-width={size * 0.12} />
              <polygon points={points} class="outline" stroke-width={size * 0.06} stroke-dasharray={checked ? undefined : `${size * 0.16} ${size * 0.1}`} />
              <rect
                x={middle.x - width / 2}
                y={middle.y - size * 0.25}
                width={width}
                height={size * 0.5}
                rx={size * 0.1}
              />
              {!checked && (
                <Icon name="warning" x={middle.x - width / 2 + size * 0.1} y={middle.y - size * 0.19} width={size * 0.38} height={size * 0.38} />
              )}
              <text x={middle.x + mark / 2} y={middle.y} font-size={size * 0.42}>{label}</text>
            </g>
          );
        })}
      </svg>
      </div>
    </div>
  );
}
