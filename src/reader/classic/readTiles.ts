import type { DetectedTile, Point } from '../types';
import { chromaDistance, labDistance, toLab, type Lab } from './colour';
import type { CV } from './cv';
import { agreeOnDivider, findCandidates, type Divider } from './dividers';
import { GEOMETRY, type RgbaImage } from './geometry';
import { readHalf, straightenHalf } from './halves';
import { fitPlane, predictTile, type Plane, type TilePose } from './plane';

interface Found {
  pose: TilePose;
  tile: DetectedTile;
  fit: number;
  /** Share of the outline where the tile visibly ends. */
  edge: number;
}

/** Reads every face-up tile in a photo of at most 2048 px on the long side. */
export function readTiles(cv: CV, img: RgbaImage): DetectedTile[] {
  const dividers = agreeOnDivider(findCandidates(cv, img));
  if (dividers.length === 0) return [];
  const plane = fitPlane(dividers, img.width, img.height);

  const candidates = dividers
    .filter((d) => looksLikeFace(img, predictTile(d, plane)))
    .map((d) => readOne(img, d, plane));
  const found = withoutOverlaps(standOut(candidates, plane));
  if (found.length === 0) return [];

  const missed = findMissed(cv, img, found, dividers, plane);
  return [...found, ...missed].map((f) => f.tile);
}

function readOne(img: RgbaImage, divider: Divider, plane: Plane): Found {
  const pose = predictTile(divider, plane);
  const [a, b] = ([0, 1] as const).map((half) => readHalf(straightenHalf(img, pose, half), divider.lab));
  const tile: DetectedTile = {
    corners: pose.corners.map((c) => ({
      x: Math.min(img.width, Math.max(0, c.x)),
      y: Math.min(img.height, Math.max(0, c.y)),
    })) as DetectedTile['corners'],
    halves: [a.reading, b.reading],
    needsReview: a.reading.reasons.length + b.reading.reasons.length > 0,
  };
  for (const half of [0, 1] as const) if (isCutOff(img, pose, half)) markHidden(tile, half);
  return {
    pose,
    tile,
    fit: Math.min(a.fit, b.fit),
    edge: edgeEvidence(img, pose),
  };
}

function markHidden(tile: DetectedTile, half: 0 | 1): void {
  const { reasons } = tile.halves[half];
  if (!reasons.includes('partly-hidden')) reasons.push('partly-hidden');
  tile.needsReview = true;
}

/** Whether pips on this half could lie beyond the edge of the photo. */
const isCutOff = ({ width, height }: RgbaImage, pose: TilePose, half: 0 | 1) =>
  [-0.53, 0.53].some((u) =>
    [0.08, 1.17].some((v) => {
      const p = pose.place(half, u, v);
      return p.x < 0 || p.y < 0 || p.x > width || p.y > height;
    }),
  );

function colourAt({ data, width, height }: RgbaImage, p: Point): Lab | null {
  const [x, y] = [Math.floor(p.x), Math.floor(p.y)];
  if (x < 0 || y < 0 || x >= width || y >= height) return null;
  const i = (y * width + x) * 4;
  return toLab(data[i], data[i + 1], data[i + 2]);
}

/** No layout puts a pip between the columns, so these lines are always bare face. */
function bareSamples(img: RgbaImage, pose: TilePose): (Lab | null)[] {
  const samples: (Lab | null)[] = [];
  for (const half of [0, 1] as const)
    for (const u of [-0.19, 0.19])
      for (let v = 0.15; v < 1.15; v += 0.14) samples.push(colourAt(img, pose.place(half, u, v)));
  return samples;
}

const medianLab = (labs: Lab[]): Lab =>
  [0, 1, 2].map((c) => labs.map((l) => l[c]).sort((a, b) => a - b)[labs.length >> 1]) as Lab;

/** At least half of a real tile is visible, and it is all one light colour. */
function looksLikeFace(img: RgbaImage, pose: TilePose): boolean {
  const samples = bareSamples(img, pose);
  const seen = samples.filter((s) => s !== null);
  if (seen.length < samples.length / 2) return false;
  const face = medianLab(seen);
  return seen.filter((s) => labDistance(s, face) < 12).length >= samples.length / 2;
}

/** Compares colours just inside and just outside the outline. */
function edgeEvidence(img: RgbaImage, pose: TilePose): number {
  const [w, l] = [GEOMETRY.tileWidth / 2, GEOMETRY.tileLength / 2];
  const pairs: [Point, Point][] = [];
  for (const half of [0, 1] as const) {
    for (const side of [-1, 1])
      for (let v = 0.1; v < 1.1; v += 0.1)
        pairs.push([pose.place(half, side * (w - 0.07), v), pose.place(half, side * (w + 0.1), v)]);
    for (let u = -0.45; u <= 0.45; u += 0.1)
      pairs.push([pose.place(half, u, l - 0.07), pose.place(half, u, l + 0.1)]);
  }
  const differ = pairs.filter(([p, q]) => {
    const [a, b] = [colourAt(img, p), colourAt(img, q)];
    return a !== null && b !== null && a[0] > b[0] && labDistance(a, b) > 10;
  });
  return differ.length / pairs.length;
}

const centreOf = (pose: TilePose) => pose.place(1, 0, 0);

/**
 * A mark on the table looks the same inside and outside its imagined tile. A
 * tile hemmed in by others may show no edge, so its neighbours vouch for it.
 */
function standOut(found: Found[], plane: Plane): Found[] {
  const clear = found.filter((f) => f.edge >= 0.35);
  return found.filter((f) => {
    if (clear.includes(f)) return true;
    const p = plane.toFlat(centreOf(f.pose));
    return clear.some((g) => {
      const q = plane.toFlat(centreOf(g.pose));
      return Math.hypot(p.x - q.x, p.y - q.y) < 2.7 * plane.unit;
    });
  });
}

function contains(corners: Point[], p: Point): boolean {
  return corners.every((a, i) => {
    const b = corners[(i + 1) % corners.length];
    return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) >= 0;
  });
}

/** How much of one half of a tile lies within another tile, 0-1. */
function overlap(a: TilePose, half: 0 | 1, b: TilePose): number {
  let [inside, all] = [0, 0];
  for (let u = -0.55; u <= 0.56; u += 0.11)
    for (let v = 0.05; v < 1.25; v += 0.1) {
      all++;
      if (contains(b.corners, a.place(half, u, v))) inside++;
    }
  return inside / all;
}

/** Enough overlap to hide a pip, and more than touching tiles show through small errors. */
const COVERED = 0.1;

/**
 * Two tiles cannot each cover the other's divider with both still visible, so
 * the poorer of such a pair is a mistake. Otherwise one tile lies partly on
 * another: both are real, and whichever may be covered needs checking.
 */
function withoutOverlaps(found: Found[]): Found[] {
  const kept: Found[] = [];
  for (const f of [...found].sort((a, b) => b.fit - a.fit)) {
    const clash = kept.some(
      (k) => contains(k.pose.corners, centreOf(f.pose)) && contains(f.pose.corners, centreOf(k.pose)),
    );
    if (clash) continue;
    for (const k of kept)
      for (const half of [0, 1] as const) {
        if (overlap(f.pose, half, k.pose) > COVERED) markHidden(f.tile, half);
        // A covered blank can still fit well, so a close call flags both.
        if (f.fit > k.fit - 0.15 && overlap(k.pose, half, f.pose) > COVERED) markHidden(k.tile, half);
      }
    kept.push(f);
  }
  return kept;
}

const isBetween = (v: number, low: number, high: number) => v > low && v < high;

/**
 * Patches of face with no readable divider, for example under glare, or what
 * still shows of a tile under another. Always flagged.
 */
function findMissed(cv: CV, img: RgbaImage, found: Found[], dividers: Divider[], plane: Plane): Found[] {
  const STEP = 4;
  const [w, h] = [Math.floor(img.width / STEP), Math.floor(img.height / STEP)];
  const face = medianLab(dividers.map((d) => d.face));
  const mask = new cv.Mat(h, w, cv.CV_8UC1);
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  const missed: Found[] = [];
  // Wide enough to bridge the divider and most pips, so that a piece of tile stays in one piece.
  const reach = Math.max(3, Math.round((0.2 * plane.unit) / STEP) | 1);
  const bridge = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(reach, reach));
  try {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const p = { x: x * STEP + STEP / 2, y: y * STEP + STEP / 2 };
        const c = colourAt(img, p)!;
        const isFace = Math.abs(c[0] - face[0]) < 25 && chromaDistance(c, face) < 12;
        mask.data[y * w + x] = isFace && !found.some((f) => contains(f.pose.corners, p)) ? 255 : 0;
      }
    cv.morphologyEx(mask, mask, cv.MORPH_CLOSE, bridge);
    cv.findContours(mask, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_NONE);
    for (let i = 0; i < Number(contours.size()); i++) {
      const contour = contours.get(i);
      try {
        const { center, size, angle } = cv.minAreaRect(contour);
        const [short, long] = [size.width, size.height].sort((a, b) => a - b).map((s) => (s + 1) * STEP);
        const isTileSized =
          isBetween(short / (GEOMETRY.tileWidth * plane.unit), 0.55, 1.2) &&
          isBetween(long / (GEOMETRY.tileLength * plane.unit), 0.55, 1.2) &&
          cv.contourArea(contour) * STEP * STEP > 0.5 * short * long;
        if (!isTileSized) continue;
        const across = size.width <= size.height ? angle : angle + 90;
        const standIn: Divider = {
          ...dividers[0],
          centre: { x: (center.x + 0.5) * STEP, y: (center.y + 0.5) * STEP },
          angle: (across * Math.PI) / 180,
          length: plane.unit,
        };
        const f = readOne(img, standIn, plane);
        for (const half of [0, 1] as const) markHidden(f.tile, half);
        missed.push(f);
      } finally {
        contour.delete();
      }
    }
  } finally {
    for (const m of [mask, bridge, contours, hierarchy]) m.delete();
  }
  return withoutOverlaps(missed);
}
