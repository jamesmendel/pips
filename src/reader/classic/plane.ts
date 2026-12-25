import type { Point } from '../types';
import type { Divider } from './dividers';
import { GEOMETRY } from './geometry';

/** Maps between the photo and a flat, straight-down view of the table. */
export interface Plane {
  toFlat(p: Point): Point;
  toPhoto(p: Point): Point;
  /** Divider length in the flat view. */
  unit: number;
  /** False when there was too little agreement to correct for tilt. */
  corrected: boolean;
}

export interface TilePose {
  /** Clockwise in photo pixels; 0-1 border the first half. */
  corners: [Point, Point, Point, Point];
  /** Photo position of a point on a half, in the units of geometry.ts. */
  place(half: 0 | 1, u: number, v: number): Point;
}

const MIN_DIVIDERS = 6;
const MIN_SPREAD = 0.25;
/** Pulls the correction towards none unless the dividers clearly ask for it. */
const PENALTY = 3e-4;
/** If lengths still vary by more than this after correction, the tiles are not on one plane. */
const MAX_VARIATION = 0.04;
/** Leaning the camera by 30 degrees needs about 0.45 of either; more is not a real viewpoint. */
const MAX_CORRECTION = 0.5;

type Matrix = number[];

const apply = (m: Matrix, { x, y }: Point): Point => {
  const w = m[6] * x + m[7] * y + m[8];
  return { x: (m[0] * x + m[1] * y + m[2]) / w, y: (m[3] * x + m[4] * y + m[5]) / w };
};

function invert([a, b, c, d, e, f, g, h, i]: Matrix): Matrix {
  const adjugate = [
    e * i - f * h, c * h - b * i, b * f - c * e,
    f * g - d * i, a * i - c * g, c * d - a * f,
    d * h - e * g, b * g - a * h, a * e - b * d,
  ];
  const det = a * adjugate[0] + b * adjugate[3] + c * adjugate[6];
  return adjugate.map((v) => v / det);
}

const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b);
  return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

const ends = ({ centre, angle, length }: Divider): [Point, Point] => {
  const [dx, dy] = [(Math.cos(angle) * length) / 2, (Math.sin(angle) * length) / 2];
  return [{ x: centre.x - dx, y: centre.y - dy }, { x: centre.x + dx, y: centre.y + dy }];
};

/** Two perspective terms, then shear and stretch. */
const correction = ([p, q, shear, stretch]: number[]): Matrix => [
  1, shear, 0,
  0, 1 + stretch, 0,
  p, q, 1,
];

/**
 * All tiles lie on one plane and all dividers are equally long, so the right
 * view of the table is the one that makes them all the same length.
 */
export function fitPlane(dividers: Divider[], width: number, height: number): Plane {
  const flat: Plane = { toFlat: (p) => p, toPhoto: (p) => p, unit: median(dividers.map((d) => d.length)), corrected: false };
  if (dividers.length < MIN_DIVIDERS) return flat;
  const xs = dividers.map((d) => d.centre.x);
  const ys = dividers.map((d) => d.centre.y);
  const spread = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
  if (spread < MIN_SPREAD * width * height) return flat;

  const scale = Math.max(width, height) / 2;
  const inward = (p: Point): Point => ({ x: (p.x - width / 2) / scale, y: (p.y - height / 2) / scale });
  const outward = (p: Point): Point => ({ x: p.x * scale + width / 2, y: p.y * scale + height / 2 });
  const bars = dividers.map((d) => ends(d).map(inward));
  const lengths = (m: Matrix) =>
    bars.map(([a, b]) => {
      const [fa, fb] = [apply(m, a), apply(m, b)];
      return Math.hypot(fa.x - fb.x, fa.y - fb.y);
    });
  const variance = (m: Matrix) => {
    const logs = lengths(m).map(Math.log);
    const mean = logs.reduce((s, v) => s + v, 0) / logs.length;
    return logs.reduce((s, v) => s + (v - mean) ** 2, 0) / logs.length;
  };
  const cost = (params: number[]) =>
    variance(correction(params)) + PENALTY * params.reduce((s, v) => s + v * v, 0);

  const params = minimise(cost, [0, 0, 0, 0], 0.1);
  if (params.some((v) => Math.abs(v) > MAX_CORRECTION)) return flat;
  const m = correction(params);
  if (!(Math.sqrt(variance(m)) < MAX_VARIATION)) return flat;
  const back = invert(m);
  return {
    toFlat: (p) => outward(apply(m, inward(p))),
    toPhoto: (p) => outward(apply(back, inward(p))),
    unit: median(lengths(m)) * scale,
    corrected: true,
  };
}

/** Nelder-Mead: walks a simplex downhill without needing derivatives. */
function minimise(cost: (x: number[]) => number, start: number[], step: number): number[] {
  let simplex = [start, ...start.map((_, i) => start.map((v, j) => (i === j ? v + step : v)))].map((x) => ({
    x,
    c: cost(x),
  }));
  for (let round = 0; round < 400; round++) {
    simplex.sort((a, b) => a.c - b.c);
    const worst = simplex[simplex.length - 1];
    const best = simplex[0];
    if (worst.c - best.c < 1e-12) break;
    const rest = simplex.slice(0, -1);
    const middle = start.map((_, j) => rest.reduce((s, p) => s + p.x[j], 0) / rest.length);
    const along = (t: number) => {
      const x = middle.map((v, j) => v + t * (worst.x[j] - v));
      return { x, c: cost(x) };
    };
    const reflected = along(-1);
    if (reflected.c < best.c) {
      const expanded = along(-2);
      simplex = [...rest, expanded.c < reflected.c ? expanded : reflected];
    } else if (reflected.c < rest[rest.length - 1].c) {
      simplex = [...rest, reflected];
    } else {
      const contracted = along(reflected.c < worst.c ? -0.5 : 0.5);
      if (contracted.c < Math.min(worst.c, reflected.c)) simplex = [...rest, contracted];
      else
        simplex = simplex.map((p) => {
          const x = p.x.map((v, j) => best.x[j] + (v - best.x[j]) / 2);
          return { x, c: cost(x) };
        });
    }
  }
  return simplex.sort((a, b) => a.c - b.c)[0].x;
}

/** Everything about a tile's position follows from its divider. */
export function predictTile(divider: Divider, plane: Plane): TilePose {
  const [a, b] = ends(divider).map(plane.toFlat);
  const centre = plane.toFlat(divider.centre);
  const long = Math.hypot(b.x - a.x, b.y - a.y);
  const [c, s] = [(b.x - a.x) / long, (b.y - a.y) / long];
  // Without a correction, nearby tiles look bigger; the tile's own divider says by how much.
  const unit = plane.corrected ? plane.unit : long;
  const at = (u: number, v: number) =>
    plane.toPhoto({
      x: centre.x + unit * (u * c - v * s),
      y: centre.y + unit * (u * s + v * c),
    });
  const [w, l] = [GEOMETRY.tileWidth / 2, GEOMETRY.tileLength / 2];
  return {
    corners: [at(-w, -l), at(w, -l), at(w, l), at(-w, l)],
    place: (half, u, v) => (half === 1 ? at(u, v) : at(-u, -v)),
  };
}
