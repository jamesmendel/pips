import type { Point } from '../types';
import { chromaDistance, labDistance, toLab, type Lab } from './colour';
import type { CV } from './cv';
import type { RgbaImage } from './geometry';

export interface Divider {
  centre: Point;
  /** Direction of the long side, in radians. */
  angle: number;
  length: number;
  thickness: number;
  /** Colour of the bar itself. */
  lab: Lab;
  /** Colour of the tile face around it. */
  face: Lab;
  /** How completely the bar fills its bounding box, 0-1. */
  fill: number;
}

const MIN_LENGTH = 25;
const PROPORTIONS = [7, 18];
const MIN_FILL = 0.8;
/** The face must be at least this much lighter than the bar. */
const MIN_CONTRAST = 25;
const SAME_LENGTH = Math.log(1.35);
const SAME_COLOUR = 25;
const SAME_FACE = 14;

/**
 * Points just off the bar, in bar lengths, that are bare tile face on every
 * tile: past both ends, and between the pip columns on both sides.
 */
const FACE_POINTS: [number, number][] = [
  [-0.56, 0], [0.56, 0],
  [-0.19, -0.1], [0.19, -0.1], [-0.19, 0.1], [0.19, 0.1],
];
const BAR_POINTS = [-0.4, -0.2, 0, 0.2, 0.4];

function sampler({ data, width, height }: RgbaImage) {
  /** Mean colour of the 3x3 pixels around a point, or null off the photo. */
  return (p: Point): Lab | null => {
    const [x, y] = [Math.round(p.x), Math.round(p.y)];
    if (x < 1 || y < 1 || x >= width - 1 || y >= height - 1) return null;
    const sum = [0, 0, 0];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const i = ((y + dy) * width + x + dx) * 4;
        for (let c = 0; c < 3; c++) sum[c] += data[i + c];
      }
    return toLab(sum[0] / 9, sum[1] / 9, sum[2] / 9);
  };
}

const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1];
const medianLab = (labs: Lab[]): Lab => [0, 1, 2].map((c) => median(labs.map((l) => l[c]))) as Lab;

/** Dark, straight, solid bars of the right proportions with lighter surface all round. */
export function findCandidates(cv: CV, img: RgbaImage): Divider[] {
  const src = cv.matFromImageData(img as ImageData);
  const grey = new cv.Mat();
  const dark = new cv.Mat();
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  const sample = sampler(img);
  const found: Divider[] = [];
  try {
    cv.cvtColor(src, grey, cv.COLOR_RGBA2GRAY);
    // Smooth out sensor noise, which otherwise frays the edges of the bar.
    cv.GaussianBlur(grey, grey, new cv.Size(5, 5), 0);
    const block = (Math.round(Math.max(img.width, img.height) / 24) | 1) + 2;
    cv.adaptiveThreshold(grey, dark, 255, cv.ADAPTIVE_THRESH_MEAN_C, cv.THRESH_BINARY_INV, block, 25);
    cv.findContours(dark, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_NONE);
    for (let i = 0; i < Number(contours.size()); i++) {
      const contour = contours.get(i);
      try {
        const divider = asDivider(cv, contour, sample);
        if (divider) found.push(divider);
      } finally {
        contour.delete();
      }
    }
  } finally {
    for (const m of [src, grey, dark, contours, hierarchy]) m.delete();
  }
  return found;
}

function asDivider(
  cv: CV,
  contour: ReturnType<InstanceType<CV['MatVector']>['get']>,
  sample: (p: Point) => Lab | null,
): Divider | null {
  if (contour.rows < 2 * MIN_LENGTH) return null;
  const { center, size, angle } = cv.minAreaRect(contour);
  // Contours run through pixel centres, so the real shape is one pixel larger.
  const length = Math.max(size.width, size.height) + 1;
  const thickness = Math.min(size.width, size.height) + 1;
  if (length < MIN_LENGTH) return null;
  if (length / thickness < PROPORTIONS[0] || length / thickness > PROPORTIONS[1]) return null;
  const area = cv.contourArea(contour) + contour.rows / 2 + 1;
  const fill = Math.min(1, area / (length * thickness));
  if (fill < MIN_FILL) return null;

  const direction = ((size.width >= size.height ? angle : angle + 90) * Math.PI) / 180;
  const [c, s] = [Math.cos(direction), Math.sin(direction)];
  const at = (u: number, v: number): Point => ({
    x: center.x + length * (u * c - v * s),
    y: center.y + length * (u * s + v * c),
  });
  const bar = BAR_POINTS.map((u) => sample(at(u, 0)));
  const around = FACE_POINTS.map(([u, v]) => sample(at(u, v)));
  if (!bar.every((l) => l !== null) || !around.every((l) => l !== null)) return null;
  const lab = medianLab(bar);
  if (around.some((l) => l[0] < lab[0] + MIN_CONTRAST)) return null;
  const face = medianLab(around);
  if (around.some((l) => labDistance(l, face) > SAME_COLOUR)) return null;
  return { centre: { x: center.x, y: center.y }, angle: direction, length, thickness, lab, face, fill };
}

/**
 * All dividers share one size and colour, and sit on the same white face. Keep
 * the largest group that agrees; brighter faces and cleaner bars settle ties.
 */
export function agreeOnDivider(candidates: Divider[]): Divider[] {
  const brightest = Math.max(...candidates.map((d) => d.face[0]));
  let best: Divider[] = [];
  let bestScore = 0;
  for (const seed of candidates) {
    const group = candidates.filter(
      (d) =>
        Math.abs(Math.log(d.length / seed.length)) < SAME_LENGTH &&
        labDistance(d.lab, seed.lab) < SAME_COLOUR &&
        chromaDistance(d.face, seed.face) < SAME_FACE,
    );
    const score = group.reduce((sum, d) => sum + (d.face[0] / brightest) ** 2 * d.fill, 0);
    if (score > bestScore) [best, bestScore] = [group, score];
  }
  return best;
}
