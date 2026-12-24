/**
 * Everything specific to James's domino set, measured from reference/train_set.jpg.
 *
 * Lengths are in divider lengths. For each half, u runs along the divider from
 * its centre and v runs away from the divider. The two halves are the same
 * drawing turned by 180 degrees.
 */
export interface RgbaImage {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface Pip {
  u: number;
  v: number;
  r: number;
}

export const GEOMETRY = {
  tileWidth: 1.25,
  tileLength: 2.5,
  dividerThickness: 1 / 12,
  pipRadius: 0.13,
  /** 10, 11 and 12 use slightly smaller pips. */
  smallPipRadius: 0.11,
};

const [L, C, R] = [-0.38, 0, 0.38];
const ROWS3 = [0.27, 0.625, 0.98];
const ROWS4 = [0.22, 0.49, 0.76, 1.03];
const MIDDLE = 0.625;

const column = (u: number, rows: number[]): [number, number][] => rows.map((v) => [u, v]);
const corners = [...column(L, [ROWS3[0], ROWS3[2]]), ...column(R, [ROWS3[0], ROWS3[2]])];
const sixes = [...column(L, ROWS3), ...column(R, ROWS3)];
const eights = [...column(L, ROWS4), ...column(R, ROWS4)];

const LAYOUTS: [number, number][][] = [
  [],
  [[C, MIDDLE]],
  [[R, ROWS3[0]], [L, ROWS3[2]]],
  [[R, ROWS3[0]], [C, MIDDLE], [L, ROWS3[2]]],
  corners,
  [...corners, [C, MIDDLE]],
  sixes,
  [...sixes, [C, MIDDLE]],
  [...sixes, [C, ROWS3[0]], [C, ROWS3[2]]],
  [...sixes, ...column(C, ROWS3)],
  [...eights, [C, ROWS4[0]], [C, ROWS4[3]]],
  [...eights, [C, ROWS4[0]], [C, MIDDLE], [C, ROWS4[3]]],
  [...eights, ...column(C, ROWS4)],
];

export function layoutFor(value: number): Pip[] {
  const r = value >= 10 ? GEOMETRY.smallPipRadius : GEOMETRY.pipRadius;
  return LAYOUTS[value].map(([u, v]) => ({ u, v, r }));
}

export type ColourClass = 'blue' | 'plum' | 'yellow' | 'orange' | 'grey' | 'dark';

export const COLOUR_CLASS: Record<number, ColourClass> = {
  1: 'blue', 2: 'dark', 3: 'plum', 4: 'grey', 5: 'dark', 6: 'yellow',
  7: 'dark', 8: 'dark', 9: 'dark', 10: 'orange', 11: 'dark', 12: 'grey',
};
