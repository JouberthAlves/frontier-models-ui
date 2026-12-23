import type { Rect } from '../types';

// Where the large prints of an open game go on the page. The still version puts its own there too: no three.js here.

export interface Spot {
  x: number;
  y: number;
  w: number;
}

/** One large print in the middle of the free window, or two as large as they fit, one lower than the other. */
export function spotsIn({ x, y, w, h }: Rect): { one: Spot; two: [Spot, Spot] } {
  const [cx, cy] = [x + w / 2, y + h / 2];
  const fit = (across: number, down: number) => Math.min(across, (down * 16) / 9);
  // The name of each one hangs from its lower edge by this many px.
  const tall = Math.max(60, h - 14);
  const middle = y + tall / 2;
  const beside = fit(w * 0.47, tall * 0.9);
  const over = fit(w * 0.9, tall * 0.44);
  const pair: [Spot, Spot] =
    beside > over
      ? [{ x: x + w * 0.25, y: middle, w: beside }, { x: x + w * 0.75, y: middle, w: beside }]
      : [
          { x: x + w * 0.02 + over / 2, y: middle - tall * 0.248, w: over },
          { x: x + w * 0.98 - over / 2, y: middle + tall * 0.248, w: over }
        ];
  return { one: { x: cx, y: cy, w: fit(w * 0.95, h * 0.94) }, two: pair };
}
