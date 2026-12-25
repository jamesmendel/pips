import type { Tile } from '../game/rules';

const [L, C, R] = [22, 50, 78];
const [A, M, B] = [22, 50, 78];
const ROWS4 = [17, 39, 61, 83];
const col = (x: number, ys: number[]) => ys.map((y): [number, number] => [x, y]);
const corners = [...col(L, [A, B]), ...col(R, [A, B])];
const six = [...col(L, [A, M, B]), ...col(R, [A, M, B])];
const eight = [...col(L, ROWS4), ...col(R, ROWS4)];
const middle: [number, number] = [C, M];
const PIPS: [number, number][][] = [
  [], [middle], [[R, A], [L, B]], [[R, A], middle, [L, B]], corners, [...corners, middle], six, [...six, middle],
  [...six, ...col(C, [A, B])], [...six, ...col(C, [A, M, B])], [...eight, ...col(C, [17, 83])],
  [...eight, ...col(C, [17, 50, 83])], [...eight, ...col(C, ROWS4)],
];
const COLOURS = [
  '', '#2a8fc0', '#17492b', '#7a2e4f', '#6a706e', '#1d3a6b', '#e3ae00', '#36456b', '#17492b', '#3a2a78', '#ee7414', '#111', '#8a9391',
];

function Half({ value, turned }: { value: number; turned?: boolean }) {
  return (
    <g transform={turned ? 'rotate(180 50 50)' : undefined}>
      {PIPS[value].map(([x, y]) => (
        <circle key={`${x},${y}`} cx={x} cy={y} r={value > 9 ? 8.5 : 10} fill={COLOURS[value]} />
      ))}
    </g>
  );
}

/** One half on its own, for picking from. */
export const HalfTile = ({ value }: { value: number }) => (
  <svg viewBox="0 0 100 100" aria-hidden="true"><Half value={value} /></svg>
);

/** A drawn tile. Decorative unless given a label. */
export function Domino({ tile: [a, b], upright, label }: { tile: Tile; upright?: boolean; label?: string }) {
  const second = upright ? 'translate(0 108)' : 'translate(208 0) rotate(90)';
  const first = upright ? undefined : 'translate(100 0) rotate(90)';
  return (
    <svg
      class="domino"
      viewBox={upright ? '-6 -6 112 220' : '-6 -6 220 112'}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : 'true'}
    >
      <rect x="-5" y="-5" width={upright ? 110 : 218} height={upright ? 218 : 110} rx="16" class="domino-face" />
      <g transform={first}>
        <Half value={a} turned />
      </g>
      <g transform={second}>
        <Half value={b} />
      </g>
      {upright ? <rect x="10" y="100" width="80" height="8" /> : <rect x="100" y="10" width="8" height="80" />}
    </svg>
  );
}
