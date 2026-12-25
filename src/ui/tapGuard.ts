const DOUBLE_TAP_MS = 400;
const SAME_SPOT_PX = 30;

/**
 * When a tap changes what is on screen, the second half of an accidental double
 * tap lands on whatever has appeared there. Drop a quick second tap at the same
 * spot if it would hit something else.
 */
export function guardDoubleTaps(root: Window = window): void {
  let last = { time: -Infinity, x: 0, y: 0, control: null as Element | null };
  // Typing in between means these were two separate taps.
  root.addEventListener('input', () => (last = { ...last, time: -Infinity }), { capture: true });
  root.addEventListener(
    'click',
    (event) => {
      if (event.detail === 0) return; // From a keyboard or assistive technology.
      const target = event.target as Element;
      // Tapping a label also clicks its input; that is still one tap.
      const control = target.closest('label')?.control ?? target.closest('button, a, input') ?? target;
      const { clientX: x, clientY: y, timeStamp: time } = event;
      const isSecondTap = time - last.time < DOUBLE_TAP_MS && Math.hypot(x - last.x, y - last.y) < SAME_SPOT_PX;
      if (isSecondTap && control !== last.control) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      last = { time, x, y, control };
    },
    { capture: true },
  );
}
