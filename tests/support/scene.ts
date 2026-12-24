import sharp from 'sharp';
import type { Tile } from '../../src/game/rules';
import { loadCv } from '../../src/reader/classic/cv';
import { GEOMETRY, layoutFor, type RgbaImage } from '../../src/reader/classic/geometry';
import type { Point } from '../../src/reader/types';

export interface SceneTile {
  tile: Tile;
  /** Centre of the divider. */
  x: number;
  y: number;
  /** Direction of the divider in degrees, clockwise on screen. */
  angle: number;
  hideDivider?: boolean;
}

export interface Scene {
  width: number;
  height: number;
  /** Divider length in pixels. */
  unit: number;
  tiles: SceneTile[];
  surface?: 'plain' | 'wood';
  /** Dark bars lying on the table, shaped like dividers but of varied length. */
  strayBars?: number;
  /** Gaussian blur in pixels. */
  blur?: number;
  /** 0-1: how much darker the far corner is. */
  lightFalloff?: number;
  /** 0-1: how yellow the light is. */
  warmth?: number;
  tiltDegrees?: number;
  /** Sensor noise, standard deviation in grey levels. */
  noise?: number;
  seed?: number;
  /** Replaces the usual pip colour, by value. */
  pipColours?: Record<number, string>;
}

export interface TileTruth {
  tile: Tile;
  centre: Point;
  corners: [Point, Point, Point, Point];
}

const PIP_COLOURS: Record<number, string> = {
  1: '#2a8fc0', 2: '#12351f', 3: '#6b2f4a', 4: '#555a58', 5: '#16233f', 6: '#e8b90f',
  7: '#1f2740', 8: '#10301c', 9: '#221a45', 10: '#f07a1c', 11: '#0a0a0c', 12: '#70787a',
};

function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rotate = (x: number, y: number, degrees: number): Point => {
  const a = (degrees * Math.PI) / 180;
  return { x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) };
};

/** A camera leaning back by this angle, as a 3x3 matrix in row order. */
function tiltMatrix({ width, height, tiltDegrees = 0 }: Scene): number[] {
  const a = (tiltDegrees * Math.PI) / 180;
  const f = 1.2 * Math.max(width, height);
  const [cx, cy, s, c] = [width / 2, height / 2, Math.sin(a), Math.cos(a)];
  // Relative to the centre: (X, Y) -> (fX, fYcos) / (f - Ysin)
  const w = [0, -s / f, 1 + (cy * s) / f];
  return [
    1 + cx * w[0], cx * w[1], -cx + cx * w[2],
    cy * w[0], c + cy * w[1], -cy * c + cy * w[2],
    ...w,
  ];
}

function apply(m: number[], p: Point): Point {
  const w = m[6] * p.x + m[7] * p.y + m[8];
  return { x: (m[0] * p.x + m[1] * p.y + m[2]) / w, y: (m[3] * p.x + m[4] * p.y + m[5]) / w };
}

/** Where every tile really is in the finished photo. */
export function tileTruth(scene: Scene): TileTruth[] {
  const m = tiltMatrix(scene);
  const [w, l] = [(GEOMETRY.tileWidth / 2) * scene.unit, (GEOMETRY.tileLength / 2) * scene.unit];
  return scene.tiles.map(({ tile, x, y, angle }) => {
    const place = (dx: number, dy: number) => {
      const p = rotate(dx, dy, angle);
      return apply(m, { x: x + p.x, y: y + p.y });
    };
    return { tile, centre: place(0, 0), corners: [place(-w, -l), place(w, -l), place(w, l), place(-w, l)] };
  });
}

function tileSvg({ tile, x, y, angle, hideDivider }: SceneTile, scene: Scene): string {
  const s = scene.unit;
  const [w, l, t] = [GEOMETRY.tileWidth * s, GEOMETRY.tileLength * s, GEOMETRY.dividerThickness * s];
  const half = (value: number) =>
    layoutFor(value)
      .map(({ u, v, r }) => {
        const [cx, cy, pr] = [u * s, v * s, r * s];
        const fill = scene.pipColours?.[value] ?? PIP_COLOURS[value];
        return `<circle cx="${cx}" cy="${cy}" r="${pr}" fill="${fill}"/>
          <ellipse cx="${cx}" cy="${cy + pr * 0.55}" rx="${pr * 0.22}" ry="${pr * 0.14}" fill="#fff" opacity="0.8"/>`;
      })
      .join('');
  const box = (dx: number, dy: number, fill: string, extra = '') =>
    `<rect x="${-w / 2 + dx}" y="${-l / 2 + dy}" width="${w}" height="${l}" rx="${0.15 * s}" fill="${fill}" ${extra}/>`;
  return `<g transform="translate(${x} ${y}) rotate(${angle})">
    ${box(0.03 * s, 0.04 * s, '#000', 'opacity="0.35"')}
    ${box(0, 0, '#cfccc2')}
    <rect x="${-w / 2 + 0.02 * s}" y="${-l / 2 + 0.02 * s}" width="${w - 0.04 * s}" height="${l - 0.04 * s}" rx="${0.14 * s}" fill="#f1efe8"/>
    <rect x="${-s / 2}" y="${-t / 2}" width="${s}" height="${t}" fill="#0b0b0d"/>
    ${half(tile[1])}<g transform="rotate(180)">${half(tile[0])}</g>
    ${hideDivider ? `<ellipse cx="0" cy="0" rx="${0.6 * s}" ry="${0.13 * s}" fill="#fff"/>` : ''}
  </g>`;
}

function surfaceSvg(scene: Scene, next: () => number): string {
  const { width, height } = scene;
  const base = `<rect width="${width}" height="${height}" fill="#7a5230"/>`;
  if (scene.surface !== 'wood') return base;
  const grain = Array.from({ length: Math.round(height / 9) }, () => {
    const y = next() * height;
    const bend = (next() - 0.5) * 60;
    const shade = next() < 0.5 ? '#4a2d16' : '#a57748';
    return `<path d="M0 ${y} Q ${width / 2} ${y + bend} ${width} ${y + (next() - 0.5) * 40}" stroke="${shade}"
      stroke-width="${1 + next() * 5}" opacity="${0.25 + next() * 0.5}" fill="none"/>`;
  });
  return base + grain.join('');
}

function strayBarsSvg(scene: Scene, next: () => number): string {
  const { width, height, unit } = scene;
  const bars: string[] = [];
  for (let tries = 0; bars.length < (scene.strayBars ?? 0) && tries < 2000; tries++) {
    const length = unit * (0.4 + next() * 1.8);
    const [x, y] = [next() * width, next() * height];
    if (scene.tiles.some((t) => Math.hypot(t.x - x, t.y - y) < 1.5 * unit + length / 2)) continue;
    bars.push(`<rect x="${-length / 2}" y="${-length / 24}" width="${length}" height="${length / 12}" fill="#0b0b0d"
      transform="translate(${x} ${y}) rotate(${next() * 180})"/>`);
  }
  return bars.join('');
}

export async function renderScene(scene: Scene): Promise<RgbaImage> {
  const { width, height } = scene;
  const next = random(scene.seed ?? 1);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs><linearGradient id="dim" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${scene.lightFalloff ?? 0}"/>
    </linearGradient></defs>
    ${surfaceSvg(scene, next)}${strayBarsSvg(scene, next)}${scene.tiles.map((t) => tileSvg(t, scene)).join('')}
    <rect width="${width}" height="${height}" fill="url(#dim)"/></svg>`;
  let data = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();

  if (scene.tiltDegrees) {
    const { cv } = await loadCv();
    const src = cv.matFromArray(height, width, cv.CV_8UC4, data as unknown as number[]);
    const dst = new cv.Mat();
    const m = cv.matFromArray(3, 3, cv.CV_64F, tiltMatrix(scene));
    cv.warpPerspective(src, dst, m, new cv.Size(width, height), cv.INTER_LINEAR, cv.BORDER_REPLICATE, new cv.Scalar());
    data = Buffer.from(dst.data);
    for (const mat of [src, dst, m]) mat.delete();
  }
  if (scene.blur) {
    data = await sharp(data, { raw: { width, height, channels: 4 } }).blur(scene.blur).raw().toBuffer();
  }

  const warmth = scene.warmth ?? 0;
  const gain = [1, 1 - 0.25 * warmth, 1 - 0.6 * warmth];
  const noise = scene.noise ?? 3;
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const n = noise ? (next() + next() + next() - 1.5) * 2 * noise : 0;
    for (let c = 0; c < 3; c++) out[i + c] = data[i + c] * gain[c] + n;
    out[i + 3] = 255;
  }
  return { data: out, width, height };
}

/** Loose tiles at random angles, without overlaps. The same seed gives the same scene. */
export function randomScene(seed: number, count: number, options: Partial<Scene> = {}): Scene {
  const next = random(seed);
  const width = options.width ?? 1600;
  const height = options.height ?? 1200;
  const deck: Tile[] = [];
  for (let a = 0; a <= 12; a++) for (let b = 0; b <= a; b++) deck.push(next() < 0.5 ? [a, b] : [b, a]);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  let unit = options.unit ?? Math.min(110, Math.sqrt((width * height) / (count * 18)));
  for (;;) {
    const tiles: SceneTile[] = [];
    const margin = 1.6 * unit;
    for (let tries = 0; tiles.length < count && tries < 5000; tries++) {
      const x = margin + next() * (width - 2 * margin);
      const y = margin + next() * (height - 2 * margin);
      if (tiles.every((t) => Math.hypot(t.x - x, t.y - y) > 2.9 * unit))
        tiles.push({ tile: deck[tiles.length], x, y, angle: next() * 360 });
    }
    if (tiles.length === count) return { seed, ...options, width, height, unit, tiles };
    unit *= 0.95;
  }
}
