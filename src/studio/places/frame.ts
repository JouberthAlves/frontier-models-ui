import { Vector3 } from 'three';
import { AXIS, BASE, FLOOR, LEAN, RINGS_OUTER } from '../measures';
import { axesOf, circle, clearShot, fitShot, shotOf, windowOf, type Shot, type Stance } from '../shots';
import type { Layout } from '../types';

/** px that stay free over the model and under it, in an upright window. */
const AIR = { top: 8, bottom: 14, side: 14 };
/** px of height the picture never goes under: to fit into less the camera would have to leave the studio. */
const LEAST = 150;
/** How far to each side the ring in front counts: the rest of it may leave by the sides. */
const FRONT = 0.35;

export interface Closeup {
  /** Beside the text: only the subject has to fit. */
  beside: Stance;
  /** Over the text the words need the open table: the picture goes down to the rings in front of the base. */
  over: { el: number; top: Vector3; radius: number };
  /** How far the subject reaches to the sides and up, in any way the hand may turn it. */
  reach: [side: number, up: number];
  /** The axis goes through the globe. */
  axis?: boolean;
}

const ball = (radius: number) => [...circle(radius, 0), new Vector3(0, 1, 0), new Vector3(0, -1, 0)];
/** The rings that lie on the table, `grow` further out than at the start. */
const feet = (grow: number) => [-FRONT, 0, FRONT].map(angle => new Vector3((RINGS_OUTER + grow) * Math.sin(angle), FLOOR, (RINGS_OUTER + grow) * Math.cos(angle)));

/** The edge of the rings as they lean at the start, so much higher on their axis. */
export const leaningRings = (height: number) => circle(RINGS_OUTER, height, 48).map(point => point.applyAxisAngle(new Vector3(0, 0, 1), LEAN));
/** The metal axis, from the middle of the globe to its tip. */
export const AXIS_LINE = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([side, up]) => new Vector3(side * AXIS.radius, up * AXIS.half, 0).applyAxisAngle(new Vector3(0, 0, 1), LEAN));
/** What a subject takes of the picture: so far to each side of the middle of the globe, and up and down. */
export function outlineOf({ az, el }: Shot, [side, high]: Closeup['reach']): Vector3[] {
  const { right, up } = axesOf(az, el);
  return Array.from({ length: 32 }, (_, k) => (k / 16) * Math.PI).map(a => new Vector3().addScaledVector(right, side * Math.cos(a)).addScaledVector(up, high * Math.sin(a)));
}

/** The globe close to the camera, with the rings on the table, and all of it out of the words. `clear`: px over the globe
 *  that a line of text needs. */
export function closeup({ beside, over, reach, axis }: Closeup, layout: Layout, grow: number, clear = 0): Shot {
  const page = windowOf(layout);
  const free = { ...page, y: page.y + clear, h: page.h - clear };
  let shot: Shot;
  if (free.x > 0.08 * layout.width) shot = shotOf(beside, layout, free);
  else {
    const into = { x: AIR.side, y: free.y + AIR.top, w: layout.width - 2 * AIR.side, h: Math.max(LEAST, free.h - AIR.top - AIR.bottom) };
    // The rings reach the edges anyway: the globe is what stands in the middle.
    shot = { ...fitShot([...ball(over.radius), over.top, ...feet(grow)], beside.az, over.el, into, layout), x: layout.width / 2 };
  }
  const subject = outlineOf(shot, reach);
  return clearShot(shot, { ...layout, free }, [circle(RINGS_OUTER + grow, FLOOR, 48), subject, circle(BASE.bottomRadius, FLOOR), ...(axis ? [AXIS_LINE] : [])], subject);
}
