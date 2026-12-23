import { Matrix4, Vector3 } from 'three';

// Sizes of the model. The radius of the globe is 1 and its centre is the origin; y goes up, the table is under it.
// The light reads the same numbers, so a piece and its shadow never disagree.

export const FLOOR = -2.18;

export const WEDGES = 6;
export const WEDGE = (Math.PI * 2) / WEDGES;
/** The wedge that faces the front with the globe at 0. */
export const FIRST_WEDGE = 1;
export const RIB = { half: 0.0165, height: 0.013 };

export const RINGS = 7;
export const PHOTOS = 40;
export const PHOTO = (Math.PI * 2) / PHOTOS;
/** Rings share one plane. `y`: their top over the middle of the globe. The gap is a little wider than in the
 *  skeleton (0.035): with a lamp of this size a thinner one casts no clear stripe. */
export const RING = { inner: 1.33, width: 0.172, pitch: 0.2205, y: 0.014, thickness: 0.03 };
export const ringInner = (i: number) => RING.inner + i * RING.pitch;
export const ringMiddle = (i: number) => ringInner(i) + RING.width / 2;
export const RINGS_OUTER = ringInner(RINGS - 1) + RING.width;
export const PRINT = { height: 0.156, seam: 0.009, thickness: 0.004 };

/** Lean of the axis at the start: rotation around z. */
export const LEAN = -0.24;
export const AXIS = { half: 1.55, radius: 0.028 };
/** Place of the clamp along the axis. */
export const CLAMP = -1.4;

export const BASE = { top: -1.92, topRadius: 1.25, bottomRadius: 1.35 };
export const COLUMN = { top: -1.25, topRadius: 0.075, bottomRadius: 0.1 };
export const baseRadius = (y: number) =>
  BASE.bottomRadius + ((y - FLOOR) / (BASE.top - FLOOR)) * (BASE.topRadius - BASE.bottomRadius);

/** Front of the drawer: a slice of the side of the base, centred on +z. `half` in radians. */
export const DRAWER = { half: 0.5, low: -2.125, high: -1.985, travel: 1.15 };

export const CRANK = { x: 1, z: 0.6, y: -1.845, arm: 0.21, armRadius: 0.026, grip: 0.07, gripLow: -1.88, gripHigh: -1.66, rest: 0.7 };

/** Leaning frame of the axis: globe, rings and axis turn inside it. */
export const leaning = (lean: number) => new Matrix4().makeRotationZ(lean);
export const axisOf = (lean: number) => new Vector3(-Math.sin(lean), Math.cos(lean), 0);
