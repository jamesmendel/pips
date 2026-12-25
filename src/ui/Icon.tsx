/** Drawn icons in one style, so they look the same on every phone. Shapes from Lucide (ISC licence). */
const SHAPES = {
  close: ['M18 6 6 18', 'm6 6 12 12'],
  left: ['m15 18-6-6 6-6'],
  right: ['m9 18 6-6-6-6'],
  warning: ['m21.73 18-8-14a2 2 0 0 0-3.46 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3', 'M12 9v4', 'M12 17h.01'],
};

/** Decorative: the control it sits in carries the name. */
export function Icon({ name, ...place }: { name: keyof typeof SHAPES; x?: number; y?: number; width?: number; height?: number }) {
  return (
    <svg class={`icon icon-${name}`} viewBox="0 0 24 24" aria-hidden="true" {...place}>
      {SHAPES[name].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}
