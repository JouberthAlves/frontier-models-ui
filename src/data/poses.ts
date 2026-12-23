import type { Body } from '../state/store';
import raw from './planetPoses.json';

/** How a planet stands when it is opened, written by scripts/planet-maps.mjs. The radius at the equator is 1.
 *  View axes: x right, y up, z to the viewer. The planet's own: x 90 degrees east, y north, z longitude 0, which is the
 *  middle of its map. */
export interface Pose {
  /** Planet to view, 3 × 3, row major. */
  pose: number[];
  /** Polar radius. Left out: a perfect ball. */
  flat?: number;
  /** Edges of the rings, which lie on the equator. Between them runs saturn-rings.webp: first row the side of the sun,
   *  second how much it covers, third the other side. */
  rings?: { inner: number; outer: number };
}

const poses = raw as Partial<Record<string, Partial<Record<Body, Pose>>>>;

export const poseOf = (runId: string, body: Body): Pose | undefined => poses[runId]?.[body];
