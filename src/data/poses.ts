import { clamp, RAD } from '../lib/math';
import type { Body } from '../state/store';
import raw from './planetPoses.json';

/** How the hand may move an open planet, in radians. The camera looks down at it by `el`. `tilt`: the most to each side, for
 *  any of them. `lean`: the furthest rings may be from lying flat: past it they would cut the grip of the crank, wherever it
 *  stands. `room`: rings start with so much left to both sides. */
export const HOLD = { el: 0.14, tilt: 65 * RAD, lean: 48 * RAD, room: 15 * RAD };

/** How a planet stands when it is opened, written by scripts/planet-maps.mjs. The radius at the equator is 1.
 *  View axes: x right, y up, z to the viewer. The planet's own: x 90 degrees east, y north, z longitude 0, which is the
 *  middle of its map. */
interface Pose {
  /** Planet to view, 3 × 3, row major. */
  pose: number[];
  /** Polar radius. Left out: a perfect ball. */
  flat?: number;
  /** Edges of the rings, which lie on the equator. Between them runs saturn-rings.webp: first row the side of the sun,
   *  second how much it covers, third the other side. */
  rings?: { inner: number; outer: number };
  /** Its map is kept at 4096 px too. */
  large?: boolean;
}

/** From where to where a planet with rings may be tilted, once it is turned: further, the rings would lean too much and the
 *  hand would move with nothing answering. */
function leanRange([, b, , , e, , , h]: number[], turn: number): [number, number] {
  // The north of the planet, turned around the vertical of the picture. Its height over the table goes as a cosine.
  const north = h * Math.cos(turn) - b * Math.sin(turn);
  const [up, back] = [e * Math.cos(HOLD.el) + north * Math.sin(HOLD.el), e * Math.sin(HOLD.el) - north * Math.cos(HOLD.el)];
  const middle = Math.atan2(back, up);
  const half = Math.acos(Math.min(1, Math.cos(HOLD.lean) / Math.hypot(e, north)));
  return [clamp(middle - half, -HOLD.tilt, HOLD.tilt), clamp(middle + half, -HOLD.tilt, HOLD.tilt)];
}

/** One that its project shows with the rings almost at their limit starts a little lower. */
function eased(own: Pose): Pose {
  if (!own.rings) return own;
  const [low, high] = leanRange(own.pose, 0);
  const by = Math.min(0, high - HOLD.room) + Math.max(0, low + HOLD.room);
  if (!by) return own;
  const [cos, sin] = [Math.cos(by), Math.sin(by)];
  const [a, b, c, d, e, f, g, h, i] = own.pose;
  return { ...own, pose: [a, b, c, d * cos - g * sin, e * cos - h * sin, f * cos - i * sin, d * sin + g * cos, e * sin + h * cos, f * sin + i * cos] };
}

const poses = Object.fromEntries(
  Object.entries(raw as Record<string, Record<string, Pose>>).map(([id, own]) => [id, Object.fromEntries(Object.entries(own).map(([body, pose]) => [body, eased(pose)]))])
) as Partial<Record<string, Partial<Record<Body, Pose>>>>;

export const poseOf = (runId: string, body: Body): Pose | undefined => poses[runId]?.[body];
export const bodiesOf = (runId: string) => Object.keys(poses[runId] ?? {}) as Body[];

/** The least and the most a planet may be tilted by the hand, in radians, turned as it is. */
export function tiltsOf(runId: string, body: Body, turn: number): [number, number] {
  const own = poseOf(runId, body);
  return own?.rings ? leanRange(own.pose, turn) : [-HOLD.tilt, HOLD.tilt];
}

/** How light and how contrasted a map is printed where the lamp of the table would drown it or wash it out. All the
 *  others go as they are. */
const INK: Record<string, [light: number, contrast: number]> = {
  'opus-5.6-source mars': [1.35, 0.94],
  'sonnet-5.6-source earth': [1, 1.22]
};
export const inkOf = (runId: string, body: Body): [light: number, contrast: number] => INK[`${runId} ${body}`] ?? [1, 1];
