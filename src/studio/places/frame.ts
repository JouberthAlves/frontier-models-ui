import { Vector3 } from 'three';
import { HOLD } from '../../data/poses';
import { RAD } from '../../lib/math';
import { AXIS, BASE, FLOOR, LEAN, RINGS_OUTER } from '../measures';
import { axesOf, circle, clearShot, fitShot, hullOf, shotOf, windowOf, type Shot, type Stance } from '../shots';
import type { Layout, Rect } from '../types';

/** px that stay free around the picture: under the words at the top, and from the edges of the window. */
const AIR = { top: 8, bottom: 14, side: 14 };
/** px of height the picture never goes under. */
const LEAST = 150;
/** How far to each side the ring in front counts: the rest of it may leave by the sides. */
const FRONT = 0.35;
/** Of the stand under a planet with rings, the lowest point that has to be in the picture beside the text. */
const STAND = new Vector3(0, -2.1, 0);

export interface Closeup {
  /** Beside the text: only the subject has to fit. */
  beside: Stance;
  /** Over the text the words need the open table: the picture goes down to the rings in front of the base. */
  over: { el: number; top: Vector3 };
  /** Everywhere the subject may be, in any way the hand may turn it. */
  subject: Vector3[];
  /** It has rings of its own: all of them stay in the picture, whichever way they lean. */
  ringed?: boolean;
  /** The axis goes through the globe. */
  axis?: boolean;
}

/** A globe, a hair larger than it is: this close to the lens its outline is. */
export const BALL = [-60, -30, 0, 30, 60].flatMap(a => circle(1.02 * Math.cos(a * RAD), 1.02 * Math.sin(a * RAD), a ? 16 : 32)).concat([new Vector3(0, 1.02, 0), new Vector3(0, -1.02, 0)]);
/** All the places that rings of this radius pass by, as far as they may lean. */
export const swept = (r: number) => [-1, -0.5, 0, 0.5, 1].flatMap(share => circle(r * Math.cos(share * HOLD.lean), r * Math.sin(share * HOLD.lean), 32));
/** The rings that lie on the table, `grow` further out than at the start. */
const feet = (grow: number) => [-FRONT, 0, FRONT].map(angle => new Vector3((RINGS_OUTER + grow) * Math.sin(angle), FLOOR, (RINGS_OUTER + grow) * Math.cos(angle)));

/** The edge of the rings as they lean at the start, so much higher on their axis. */
export const leaningRings = (height: number) => circle(RINGS_OUTER, height, 48).map(point => point.applyAxisAngle(new Vector3(0, 0, 1), LEAN));
/** The metal axis, from the middle of the globe to its tip. */
export const AXIS_LINE = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([side, up]) => new Vector3(side * AXIS.radius, up * AXIS.half, 0).applyAxisAngle(new Vector3(0, 0, 1), LEAN));
/** What a subject takes of the picture: so far to each side of the middle of the globe, and up and down. */
export function outlineOf({ az, el }: Shot, [side, high]: [side: number, up: number]): Vector3[] {
  const { right, up } = axesOf(az, el);
  return Array.from({ length: 32 }, (_, k) => (k / 16) * Math.PI).map(a => new Vector3().addScaledVector(right, side * Math.cos(a)).addScaledVector(up, high * Math.sin(a)));
}

/** The globe close to the camera, with the rings on the table, and all of it out of the words. `clear`: px over the globe
 *  that a line of text needs. */
export function closeup({ beside, over, subject, ringed, axis }: Closeup, layout: Layout, grow: number, clear = 0): Shot {
  const { width } = layout;
  const page = windowOf(layout);
  const free: Rect = { ...page, y: page.y + clear, h: Math.max(LEAST, page.h - clear) };
  let shot: Shot;
  if (free.x <= 0.08 * width) {
    const into = { x: AIR.side, y: free.y + AIR.top, w: width - 2 * AIR.side, h: Math.max(LEAST, free.h - AIR.top - AIR.bottom) };
    // The rings on the table reach the edges anyway: the globe is what stands in the middle.
    shot = { ...fitShot([...subject, over.top, ...feet(grow)], beside.az, over.el, into, layout), x: width / 2 };
  } else if (ringed) {
    // The row at the top has words only at its ends: with no names over them the rings go up between those.
    const top = clear ? free.y + AIR.top : AIR.side;
    shot = fitShot([...subject, STAND], beside.az, beside.el, { x: free.x + AIR.side, y: top, w: free.w - 2 * AIR.side, h: free.y + free.h - top }, layout);
  } else shot = shotOf(beside, layout, free);
  const outline = hullOf(shot, layout, subject);
  return clearShot(shot, { ...layout, free }, [circle(RINGS_OUTER + grow, FLOOR, 48), outline, circle(BASE.bottomRadius, FLOOR), ...(axis ? [AXIS_LINE] : [])], outline);
}
