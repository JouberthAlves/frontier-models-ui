import type { Body } from '../state/store';
import raw from './planetPoses.json';

/** One number for the three colours, or red, green and blue. */
export type PerColour = number | number[];

/** How a planet sits in its photo, as scripts/planet-maps.mjs measured it. Unit: radius of the globe at the equator.
 *  View axes: x right, y up, z to the viewer. */
export interface Pose {
  /** Planet to view, 3 × 3, row major. The y axis of the planet is its north. */
  pose: number[];
  /** From the eye to the middle of the globe. */
  distance: number;
  /** Diameter of the globe over the side of the photo. */
  fill?: number;
  /** Polar radius over equatorial radius. */
  flat?: number;
  /** Part of the ground shines more (open water, lit cities): there is one more map. */
  second?: boolean;
  /** The ground has relief: steepest slope of that map. */
  relief?: number;
  /** Towards the sun. */
  sun?: number[];
  rings?: {
    inner: number;
    outer: number;
    /** How dark the shadow of the globe on the rings, and of the rings on the globe, is. */
    shadowOnRings: number;
    shadowOnGlobe: PerColour;
    /** The rings darken the ground by the same amount wherever they pass, not by how much they cover. */
    evenShadow?: boolean;
    /** Light of each side as the sun gets lower over it: what is left at the horizon, and the power it falls with. */
    litBy?: PerColour[];
    darkBy?: PerColour[];
  };
}

const poses = raw as Partial<Record<string, Partial<Record<Body, Pose>>>>;

/** Undefined while a project has no maps: that planet shows its photo and does not turn. */
export const poseOf = (runId: string, body: Body): Pose | undefined => poses[runId]?.[body];
