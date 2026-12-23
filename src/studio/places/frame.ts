import { Vector3 } from 'three';
import { FLOOR, RINGS_OUTER } from '../measures';
import { axesOf, circle, fitShot, focalOf, shotOf, windowOf, type Shot, type Stance } from '../shots';
import type { Layout } from '../types';

/** px that stay free over the model and under it, in an upright window. */
const AIR = { top: 8, bottom: 14, side: 14 };
/** How far to each side the ring in front counts: the rest of it may leave by the sides. */
const FRONT = 0.35;

export interface Closeup {
  /** Beside the text: only the subject has to fit. */
  beside: Stance;
  /** Over the text the words need the open table: the picture goes down to the rings in front of the base. */
  over: { el: number; top: Vector3; radius: number };
  /** There is a line of text at the foot of the column: the rings on the table stay out of it. */
  foot?: boolean;
}

const ball = (radius: number) => [...circle(radius, 0), new Vector3(0, 1, 0), new Vector3(0, -1, 0)];
/** The rings that lie on the table, `grow` further out than at the start. */
const feet = (grow: number) => [-FRONT, 0, FRONT].map(angle => new Vector3((RINGS_OUTER + grow) * Math.sin(angle), FLOOR, (RINGS_OUTER + grow) * Math.cos(angle)));

/** Where that line ends: share of the column, and of the height of the page. */
const LINE = { right: 0.9, bottom: 0.955 };
/** The picture may go down by this share of the page for it. */
const LOWER = 0.14;

/** In a squarish window the rings come up behind the globe as far as that line. The whole picture goes down then. */
function clearFoot(shot: Shot, { width, height }: Layout, right: number, grow: number): Shot {
  const axes = axesOf(shot.az, shot.el);
  const focal = focalOf(height);
  const far = focal / shot.scale;
  const outline = circle(RINGS_OUTER + grow, FLOOR, 90).map(point => {
    const depth = far - point.dot(axes.back);
    return { x: width / 2 + (focal * point.dot(axes.right) + (shot.x - width / 2) * far) / depth, up: (focal * point.dot(axes.up)) / depth, near: far / depth };
  });
  const over = (y: number) => outline.some(({ x, up, near }) => x < right * LINE.right && height / 2 + (y - height / 2) * near - up < height * LINE.bottom);
  let { y } = shot;
  while (y < shot.y + LOWER * height && over(y)) y += 4;
  return { ...shot, y };
}

/** The globe close to the camera, with the rings on the table. `clear`: px over the globe that a line of text needs. */
export function closeup({ beside, over, foot }: Closeup, layout: Layout, grow: number, clear = 0): Shot {
  const free = { ...windowOf(layout) };
  free.y += clear;
  free.h -= clear;
  if (free.x > 0.08 * layout.width) {
    const shot = shotOf(beside, layout, free);
    return foot ? clearFoot(shot, layout, free.x, grow) : shot;
  }
  const into = { x: AIR.side, y: free.y + AIR.top, w: layout.width - 2 * AIR.side, h: free.h - AIR.top - AIR.bottom };
  // The rings reach the edges anyway: the globe is what stands in the middle.
  return { ...fitShot([...ball(over.radius), over.top, ...feet(grow)], beside.az, over.el, into, layout), x: layout.width / 2 };
}
