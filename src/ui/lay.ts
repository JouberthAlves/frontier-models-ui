import { useEffect, useEffectEvent } from 'react';
import type { Frame, Slab } from '../studio/types';
import { stage } from './stage';

/** Calls back with every frame of the studio, and once more after every render: a new element needs its place right
 *  away. Write to refs, not to state. */
export function useFrame(follower: (frame: Frame) => void) {
  const follow = useEffectEvent(follower);
  useEffect(() => stage.follow(frame => follow(frame)));
}

/** Puts an element on a paper of the studio: same middle, same size, same turn. It needs `position: absolute` at the
 *  top left corner of the page. */
export function lay({ style }: HTMLElement, { x, y, w, h, turn }: Slab) {
  style.width = `${w}px`;
  style.height = `${h}px`;
  style.transform = `translate(${x - w / 2}px, ${y - h / 2}px) rotate(${turn}rad)`;
}

/** The same for a paper that moves, with the size it has at rest: its letters stay on it while it lies, turns and comes
 *  closer. The element needs `transform-origin: 0 0`. */
export function layOn({ style }: HTMLElement, { corners: [x0, y0, x1, y1, x2, y2, x3, y3] }: Slab, width: number, height: number) {
  const [ax, ay, bx, by] = [x1 - x2, y1 - y2, x3 - x2, y3 - y2];
  const [sx, sy] = [x0 - x1 + x2 - x3, y0 - y1 + y2 - y3];
  const area = ax * by - bx * ay || 1;
  const [g, h] = [(sx * by - bx * sy) / area, (ax * sy - sx * ay) / area];
  const [a, b, c, d] = [x1 - x0 + g * x1, y1 - y0 + g * y1, x3 - x0 + h * x3, y3 - y0 + h * y3];
  // Facing the camera there is no perspective, and the browser draws sharper letters without it.
  style.transform =
    Math.abs(g) + Math.abs(h) < 1e-4
      ? `matrix(${a / width},${b / width},${c / height},${d / height},${x0},${y0})`
      : `matrix3d(${a / width},${b / width},0,${g / width},${c / height},${d / height},0,${h / height},0,0,1,0,${x0},${y0},0,1)`;
}

/** The page without what a paper covers, for `clip-path`: whatever lies under it goes under it on the page too. `x` and
 *  `y`: where the element that is cut has its own corner. */
export const around = ({ corners }: Slab, x = 0, y = 0) =>
  `path(evenodd, "M-9999 -9999H9999V9999H-9999Z M${corners.map((n, i) => (n - (i % 2 ? y : x)).toFixed(2)).join(' ')}Z")`;
