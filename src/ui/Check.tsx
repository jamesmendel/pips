import { useEffect, useRef, useState } from 'preact/hooks';
import { duplicateTiles, pointsFor, type Game, type Score, type Tile } from '../game/rules';
import type { DetectedTile, Point, ReviewReason } from '../reader/types';
import { Domino } from './Domino';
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
  onSave(score: Score): void;
  onRetake(): void;
  onType(): void;
}

export function Check({ game, round, player, photo, initial, onSave, onRetake, onType }: Props) {
  const [tiles, setTiles] = useState(initial);
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const values = tiles.map((t) => t.tile);
  const total = pointsFor({ kind: 'tiles', tiles: values }, game.doubleBlank);
  const unchecked = tiles.filter((t) => !t.checked).length;
  const duplicates = duplicateTiles(game, round, player, values);
  const edited = typeof editing === 'number' ? tiles[editing] : null;

  return (
    <main class="screen">
      <h1>{`${game.players[player]}'s tiles, round ${round + 1}`}</h1>
      {photo && <Photo photo={photo} tiles={tiles} onPick={setEditing} />}

      {tiles.length === 0 ? (
        <section class="sheet">
          <h2>No tiles found</h2>
          <p>Try again from straight above, closer and in better light. You can also add tiles by hand or type the score.</p>
          <button type="button" class="button quiet" onClick={onType}>Type score</button>
        </section>
      ) : (
        <ul class="hand">
          {tiles.map((t, i) => (
            <li key={i}>
              <button
                type="button"
                class={t.checked ? '' : 'doubtful'}
                aria-label={`Tile ${t.tile[0]} and ${t.tile[1]}${t.checked ? '' : ', please check'}`}
                onClick={() => setEditing(i)}
              >
                <Domino tile={t.tile} />
                <span>{t.checked ? '' : '! '}{t.tile[0]} + {t.tile[1]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {duplicates.map(({ tile: [a, b], where }, i) => (
        <p class="notice" key={i}>
          {where === 'this-scan'
            ? `${a} and ${b} appears twice, but a set has only one.`
            : `${a} and ${b} is already in ${game.players[where]}'s hand this round.`}
        </p>
      ))}

      <div class="save-bar">
        {tiles.length > 0 && (
          <button type="button" class="button main" onClick={() => onSave({ kind: 'tiles', tiles: values })}>
            {`Save ${total}${unchecked ? ` (${unchecked} unchecked)` : ''}`}
          </button>
        )}
        <div class="pair">
          <button type="button" class="button on-felt" onClick={onRetake}>Retake</button>
          <button type="button" class="button on-felt" onClick={() => setEditing('new')}>Add tile</button>
        </div>
      </div>

      {editing !== null && (
        <TileEditor
          tile={edited}
          photo={photo}
          onSave={(tile) => {
            setTiles(
              edited
                ? tiles.map((t) => (t === edited ? { ...t, tile, checked: true } : t))
                : [...tiles, { tile, reasons: [], checked: true }],
            );
            setEditing(null);
          }}
          onRemove={() => {
            setTiles(tiles.filter((t) => t !== edited));
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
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
          const label = `${checked ? '' : '! '}${a}|${b}`;
          const middle = centre(corners);
          const points = corners.map((c) => `${c.x},${c.y}`).join(' ');
          return (
            <g key={i} class={checked ? '' : 'doubtful'} onClick={() => onPick(i)}>
              <polygon points={points} class="casing" stroke-width={size * 0.12} />
              <polygon points={points} class="outline" stroke-width={size * 0.06} stroke-dasharray={checked ? undefined : `${size * 0.16} ${size * 0.1}`} />
              <rect
                x={middle.x - size * (0.13 * label.length + 0.1)}
                y={middle.y - size * 0.25}
                width={size * (0.26 * label.length + 0.2)}
                height={size * 0.5}
                rx={size * 0.1}
              />
              <text x={middle.x} y={middle.y} font-size={size * 0.42}>{label}</text>
            </g>
          );
        })}
      </svg>
      </div>
    </div>
  );
}
