import type { HalfReading, ReviewReason } from '../types';
import { labDistance, toLab, type Lab } from './colour';
import { COLOUR_CLASS, GEOMETRY, layoutFor, type ColourClass, type Pip, type RgbaImage } from './geometry';
import type { TilePose } from './plane';

/** Pixels per divider length in a straightened half. */
const SCALE = 100;
const SIZE = Math.round(GEOMETRY.tileWidth * SCALE);
const CENTRE = SIZE / 2;

const LIMITS = {
  /** Lab distance from the tile face that counts as "not face", at least. */
  minContrast: 15,
  /** How far, in pixels, the pips may sit from where they should be. */
  maxShift: 6,
  /** Overlap lead over the second-best layout. One missing pip in 12 costs about 0.08. */
  minLead: 0.04,
  minOverlap: 0.5,
  minFace: 0.85,
  /** Lightness of 11's black and 12's grey pips above the divider's. */
  /** A washed-out pip is darker than the face around it by this share and this many levels. */
  faint: [0.05, 7],
  /** A reflection is brighter than the face around it by this share and this many levels. */
  glare: [0.04, 8],
  greyAbove: 20,
  blackBelow: 8,
};

export interface HalfResult {
  reading: HalfReading;
  /** Overlap between the pips seen and the best layout, 0-1. */
  fit: number;
  /** How much of the area between pips is bare tile face, 0-1. */
  faceFraction: number;
}

/** Cuts one half out of the photo, upright, with v running down the patch. */
export function straightenHalf(img: RgbaImage, pose: TilePose, half: 0 | 1): RgbaImage {
  const out = new Uint8ClampedArray(SIZE * SIZE * 4);
  const [a, b] = [pose.place(half, 0, 0), pose.place(half, 1, 0)];
  // Average several samples when the photo is much sharper than the patch.
  const n = Math.min(4, Math.max(1, Math.round(Math.hypot(a.x - b.x, a.y - b.y) / SCALE)));
  const pixel = [0, 0, 0];
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const sum = [0, 0, 0];
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const p = pose.place(half, (x + (i + 0.5) / n - CENTRE) / SCALE, (y + (j + 0.5) / n) / SCALE);
          bilinear(img, p.x - 0.5, p.y - 0.5, pixel);
          for (let c = 0; c < 3; c++) sum[c] += pixel[c];
        }
      const o = (y * SIZE + x) * 4;
      for (let c = 0; c < 3; c++) out[o + c] = sum[c] / (n * n);
      out[o + 3] = 255;
    }
  return { data: out, width: SIZE, height: SIZE };
}

function bilinear({ data, width, height }: RgbaImage, x: number, y: number, out: number[]): void {
  const cx = Math.min(width - 1.001, Math.max(0, x));
  const cy = Math.min(height - 1.001, Math.max(0, y));
  const [x0, y0] = [Math.floor(cx), Math.floor(cy)];
  const [fx, fy] = [cx - x0, cy - y0];
  const i = (y0 * width + x0) * 4;
  const down = width * 4;
  for (let c = 0; c < 3; c++)
    out[c] =
      (data[i + c] * (1 - fx) + data[i + 4 + c] * fx) * (1 - fy) +
      (data[i + down + c] * (1 - fx) + data[i + down + 4 + c] * fx) * fy;
}

/** The part of the patch that holds pips, clear of the divider and tile edges. */
const isInside = (x: number, y: number) =>
  Math.abs(x + 0.5 - CENTRE) < 0.53 * SCALE && y > 0.075 * SCALE && y < 1.17 * SCALE;
const INSIDE = Uint8Array.from({ length: SIZE * SIZE }, (_, i) => (isInside(i % SIZE, Math.floor(i / SIZE)) ? 1 : 0));

const quantile = (values: number[], q: number) => {
  const s = new Float64Array(values).sort();
  return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0;
};
const discArea = (r: number) => Math.PI * (r * SCALE) ** 2;

export function readHalf(patch: RgbaImage, dividerLab: Lab): HalfResult {
  const { labs, faceLightness } = relativeToFace(patch);
  const face: Lab = [95, 0, 0];
  const distances: number[] = [];
  for (let i = 0; i < labs.length; i++) distances.push(INSIDE[i] ? labDistance(labs[i], face) : 0);
  const strongest = quantile(distances.filter((_, i) => INSIDE[i]), 0.97);
  const threshold = Math.max(LIMITS.minContrast, strongest / 2);
  const mask = new Uint8Array(distances.length);
  for (let i = 0; i < mask.length; i++) if (distances[i] > threshold) mask[i] = 1;
  fillGlints(mask);
  const shown = grow(mask, 4);
  dropSlivers(mask);

  const match = matchLayouts(mask);
  const reasons: ReviewReason[] = [];
  const pipArea = discArea(match.value >= 10 ? GEOMETRY.smallPipRadius : GEOMETRY.pipRadius);
  if (match.lead < LIMITS.minLead || countBlobs(mask, pipArea) !== match.value) reasons.push('unclear-count');
  const washedOut = findReflections(patch, shown, match.pips);
  if (washedOut.faintPip && !reasons.includes('unclear-count')) reasons.push('unclear-count');
  if (match.overlap < LIMITS.minOverlap) reasons.push('unknown-layout');
  const faceFraction = bareFace(mask, match.pips);
  if (faceFraction < LIMITS.minFace || washedOut.glare) reasons.push('partly-hidden');
  if (coloursDisagree(match.value, pipColour(labs, mask, match.pips), dividerLab[0] * (95 / faceLightness)))
    reasons.push('colour-mismatch');
  return { reading: { value: match.value, reasons }, fit: match.overlap, faceFraction };
}

/**
 * Colours as they would look if the tile face were plain white, which cancels
 * dim or yellow light. The face is the typical colour of the brighter pixels.
 */
function relativeToFace({ data }: RgbaImage): { labs: Lab[]; faceLightness: number } {
  const brightness: number[] = [];
  for (let i = 0; i < SIZE * SIZE; i++)
    if (INSIDE[i]) brightness.push(data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]);
  const cut = quantile(brightness, 0.4);
  const channels: number[][] = [[], [], []];
  for (let i = 0; i < SIZE * SIZE; i++)
    if (INSIDE[i] && data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2] >= cut)
      for (let c = 0; c < 3; c++) channels[c].push(data[i * 4 + c]);
  const [r, g, b] = channels.map((v) => Math.max(1, quantile(v, 0.5)));
  const white = 240;
  const labs: Lab[] = [];
  for (let i = 0; i < data.length; i += 4)
    labs.push(
      toLab(
        Math.min(255, (data[i] / r) * white),
        Math.min(255, (data[i + 1] / g) * white),
        Math.min(255, (data[i + 2] / b) * white),
      ),
    );
  return { labs, faceLightness: Math.max(1, toLab(r, g, b)[0]) };
}

interface Region {
  pixels: number[];
  width: number;
  height: number;
}

/** Connected groups of pixels holding the given value. */
function regions(mask: Uint8Array, value: 0 | 1): Region[] {
  const seen = new Uint8Array(mask.length);
  const found: Region[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (seen[start] || mask[start] !== value) continue;
    const pixels = [start];
    seen[start] = 1;
    let [x0, x1, y0, y1] = [SIZE, 0, SIZE, 0];
    for (let k = 0; k < pixels.length; k++) {
      const p = pixels[k];
      const [x, y] = [p % SIZE, Math.floor(p / SIZE)];
      [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
      const near = [x > 0 ? p - 1 : -1, x < SIZE - 1 ? p + 1 : -1, p - SIZE, p + SIZE];
      for (const q of near)
        if (q >= 0 && q < mask.length && !seen[q] && mask[q] === value) {
          seen[q] = 1;
          pixels.push(q);
        }
    }
    found.push({ pixels, width: x1 - x0 + 1, height: y1 - y0 + 1 });
  }
  return found;
}

/** A glint leaves a small hole in a pip. Larger holes are real gaps between pips. */
function fillGlints(mask: Uint8Array): void {
  const limit = 0.4 * discArea(GEOMETRY.smallPipRadius);
  for (const { pixels } of regions(mask, 0)) if (pixels.length < limit) for (const p of pixels) mask[p] = 1;
}

/** Widens every marked area, to take in its blurred rim. */
function grow(mask: Uint8Array, by: number): Uint8Array {
  const wide = new Uint8Array(mask.length);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++)
      if (mask[y * SIZE + x])
        for (let py = Math.max(0, y - by); py <= Math.min(SIZE - 1, y + by); py++)
          wide.fill(1, py * SIZE + Math.max(0, x - by), py * SIZE + Math.min(SIZE, x + by + 1));
  return wide;
}

/** Thin strips are the divider or the tile's edge showing at the border, never pips. */
function dropSlivers(mask: Uint8Array): void {
  const thin = 0.5 * GEOMETRY.smallPipRadius * SCALE;
  for (const { pixels, width, height } of regions(mask, 1))
    if (Math.min(width, height) < thin) for (const p of pixels) mask[p] = 0;
}

/** An independent count that ignores where the pips are. */
function countBlobs(mask: Uint8Array, pipArea: number): number {
  return regions(mask, 1).reduce((count, { pixels, width, height }) => {
    const size = pixels.length / pipArea;
    if (size < 0.35) return count;
    const round = Math.max(width, height) / Math.min(width, height) < 1.4 && size < 1.8;
    return count + (round ? 1 : Math.max(1, Math.round(size)));
  }, 0);
}

interface Match {
  value: number;
  overlap: number;
  lead: number;
  /** Pip positions in patch pixels, after the best shift. */
  pips: { x: number; y: number; r: number }[];
}

/** 2 and 3 run along a diagonal; accept either one. */
function variants(value: number): Pip[][] {
  const pips = layoutFor(value);
  return value === 2 || value === 3 ? [pips, pips.map((p) => ({ ...p, u: -p.u }))] : [pips];
}

const discOffsets = (r: number) => {
  const offsets: [number, number][] = [];
  for (let y = -Math.ceil(r); y <= r; y++)
    for (let x = -Math.ceil(r); x <= r; x++) if (x * x + y * y <= r * r) offsets.push([x, y]);
  return offsets;
};
/** Half-width of each row of a disc, from top to bottom. */
const discRows = (r: number) =>
  Array.from({ length: 2 * Math.floor(r) + 1 }, (_, i) => Math.floor(Math.sqrt(r * r - (i - Math.floor(r)) ** 2)));
const DISCS = new Map(
  [GEOMETRY.pipRadius, GEOMETRY.smallPipRadius].map((r) => {
    const rows = discRows(r * SCALE);
    return [r, { rows, area: rows.reduce((s, w) => s + 2 * w + 1, 0) }] as const;
  }),
);

/** Overlap (intersection over union) of the pips seen with every known layout. */
function matchLayouts(mask: Uint8Array): Match {
  const total = mask.reduce((s, v) => s + v, 0);
  const halfPip = discArea(GEOMETRY.smallPipRadius) / 2;
  if (total < halfPip) return { value: 0, overlap: 1, lead: total < halfPip / 2 ? 1 : 0, pips: [] };

  // Running totals along each row, so that a row of a disc costs one subtraction.
  const running = new Int32Array(SIZE * (SIZE + 1));
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) running[y * (SIZE + 1) + x + 1] = running[y * (SIZE + 1) + x] + mask[y * SIZE + x];
  const cache = new Map<number, number>();
  const covered = (x: number, y: number, r: number) => {
    const key = (y * SIZE + x) * 2 + (r === GEOMETRY.pipRadius ? 1 : 0);
    let n = cache.get(key);
    if (n === undefined) {
      n = 0;
      const { rows } = DISCS.get(r)!;
      const top = y - (rows.length >> 1);
      for (let i = 0; i < rows.length; i++) {
        const row = (top + i) * (SIZE + 1);
        if (top + i < 0 || top + i >= SIZE) continue;
        n += running[row + Math.min(SIZE, x + rows[i] + 1)] - running[row + Math.max(0, x - rows[i])];
      }
      cache.set(key, n);
    }
    return n;
  };

  const results: Omit<Match, 'lead'>[] = [];
  for (let value = 1; value <= 12; value++) {
    let best: Omit<Match, 'lead'> = { value, overlap: -1, pips: [] };
    for (const layout of variants(value))
      for (let dy = -LIMITS.maxShift; dy <= LIMITS.maxShift; dy += 2)
        for (let dx = -LIMITS.maxShift; dx <= LIMITS.maxShift; dx += 2) {
          const pips = layout.map(({ u, v, r }) => ({
            x: Math.floor(CENTRE + u * SCALE) + dx,
            y: Math.floor(v * SCALE) + dy,
            r,
          }));
          const shared = pips.reduce((s, p) => s + covered(p.x, p.y, p.r), 0);
          const area = pips.reduce((s, p) => s + DISCS.get(p.r)!.area, 0);
          const overlap = shared / (total + area - shared);
          if (overlap > best.overlap) best = { value, overlap, pips };
        }
    results.push(best);
  }
  results.sort((a, b) => b.overlap - a.overlap);
  return { ...results[0], lead: results[0].overlap - results[1].overlap };
}

function bareFace(mask: Uint8Array, pips: Match['pips']): number {
  let [bare, all] = [0, 0];
  for (let i = 0; i < mask.length; i++) {
    if (!INSIDE[i]) continue;
    const [x, y] = [i % SIZE, Math.floor(i / SIZE)];
    if (pips.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < (p.r * SCALE + 4) ** 2)) continue;
    all++;
    if (!mask[i]) bare++;
  }
  return all ? bare / all : 0;
}

/** Every place where some layout has a pip. */
const PIP_PLACES = Array.from({ length: 13 }, (_, value) => layoutFor(value))
  .flat()
  .map(({ u, v }) => ({ x: Math.floor(CENTRE + u * SCALE), y: Math.floor(v * SCALE) }))
  .filter((p, i, all) => all.findIndex((q) => q.x === p.x && q.y === p.y) === i);
const PLACE = discOffsets(0.07 * SCALE);

/** Brightness of bare face across the patch, per channel: a level plus a slope each way. */
function faceLight(data: Uint8ClampedArray, bare: (i: number) => boolean): ((c: number, x: number, y: number) => number) | null {
  let [n, mx, my] = [0, 0, 0];
  const mean = [0, 0, 0];
  const points: number[] = [];
  for (let y = 0; y < SIZE; y += 2)
    for (let x = 0; x < SIZE; x += 2) {
      const i = y * SIZE + x;
      if (!bare(i)) continue;
      points.push(i);
      n++;
      mx += x;
      my += y;
      for (let c = 0; c < 3; c++) mean[c] += data[i * 4 + c];
    }
  if (n < 50) return null;
  [mx, my] = [mx / n, my / n];
  let [xx, xy, yy] = [0, 0, 0];
  const [xv, yv] = [[0, 0, 0], [0, 0, 0]];
  for (const i of points) {
    const [x, y] = [(i % SIZE) - mx, Math.floor(i / SIZE) - my];
    xx += x * x;
    xy += x * y;
    yy += y * y;
    for (let c = 0; c < 3; c++) {
      xv[c] += x * data[i * 4 + c];
      yv[c] += y * data[i * 4 + c];
    }
  }
  const det = xx * yy - xy * xy;
  return (c, x, y) =>
    mean[c] / n + ((xv[c] * yy - yv[c] * xy) / det) * (x - mx) + ((yv[c] * xx - xv[c] * xy) / det) * (y - my);
}

/** Signs that a lamp's reflection has washed out a pip, compared with the light nearby. */
function findReflections({ data }: RgbaImage, shown: Uint8Array, pips: Match['pips']): { faintPip: boolean; glare: boolean } {
  const clearOfPips = (x: number, y: number, margin: number) =>
    pips.every((q) => (x - q.x) ** 2 + (y - q.y) ** 2 > (q.r * SCALE + margin) ** 2);
  const bare = (i: number) => INSIDE[i] === 1 && !shown[i] && clearOfPips(i % SIZE, Math.floor(i / SIZE), 4);
  const light = faceLight(data, bare);
  if (!light) return { faintPip: false, glare: false };
  /** Difference from the expected light in one channel, averaged over a small disc of bare face. */
  const differs = (x: number, y: number, [share, levels]: number[], sign: 1 | -1) =>
    [0, 1, 2].some((c) => {
      let [sum, n] = [0, 0];
      for (const [dx, dy] of PLACE) {
        const i = (y + dy) * SIZE + x + dx;
        if (i < 0 || i >= shown.length || !bare(i)) continue;
        sum += data[i * 4 + c];
        n++;
      }
      if (n < 0.8 * PLACE.length) return false;
      const expected = light(c, x, y);
      return sign * (sum / n - expected) > Math.max(share * expected, levels);
    });
  const faintPip = PIP_PLACES.some((p) => differs(p.x, p.y, LIMITS.faint, -1));
  let glare = false;
  for (let y = 10; y < SIZE && !glare; y += 7)
    for (let x = 10; x < SIZE && !glare; x += 7) glare = differs(x, y, LIMITS.glare, 1);
  return { faintPip, glare };
}

function pipColour(labs: Lab[], mask: Uint8Array, pips: Match['pips']): Lab | null {
  const picked: Lab[] = [];
  for (const p of pips)
    for (const [dx, dy] of discOffsets(p.r * SCALE * 0.6)) {
      const i = (p.y + dy) * SIZE + p.x + dx;
      if (mask[i]) picked.push(labs[i]);
    }
  if (picked.length === 0) return null;
  return [0, 1, 2].map((c) => quantile(picked.map((l) => l[c]), 0.5)) as Lab;
}

const VIVID: ColourClass[] = ['yellow', 'orange'];

/** Only these are told apart by hue. The real set's blue is nearly as dark as its navy. */
function vividClass([l, a, b]: Lab): ColourClass | null {
  if (l > 40 && b > 35) return Math.atan2(b, a) > (70 * Math.PI) / 180 ? 'yellow' : 'orange';
  return null;
}

function coloursDisagree(value: number, seen: Lab | null, barLightness: number): boolean {
  if (value === 0 || seen === null) return false;
  const observed = vividClass(seen);
  const expected = COLOUR_CLASS[value];
  if (observed !== (VIVID.includes(expected) ? expected : null)) return true;
  const above = seen[0] - barLightness;
  if (value === 11) return above > LIMITS.greyAbove;
  if (value === 12) return above < LIMITS.blackBelow;
  return false;
}
