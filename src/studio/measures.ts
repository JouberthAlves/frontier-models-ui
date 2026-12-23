import { Vector3 } from 'three';
import { olderRuns, orbitArena, racingArena } from '../data/archive';
import { PHOTOS } from '../lib/lap';

// Sizes of the model. The radius of the globe is 1 and its centre is the origin; y goes up, the table is under it.
// The light reads the same numbers, so a piece and its shadow never disagree. How many slices and rings there are
// comes from the archive: one more game makes every ring a little thinner, and the outline stays.

export const FLOOR = -2.18;

export const WEDGES = orbitArena.length;
export const WEDGE = (Math.PI * 2) / WEDGES;
/** The author whose wedge faces the visitor at the start. The next one in the arena stands to its right. */
const FRONT_AUTHOR = 'gpt-6.3-astra-persistent-v3-source';
export const FIRST_WEDGE = Math.max(0, orbitArena.findIndex(({ id }) => id === FRONT_AUTHOR));
/** Longitude of the rib to the right of the front wedge, from the front of the model. The opening is built on it. */
export const FRONT_RIB = Math.PI / 6 - 0.84;
export const RIB = { half: 0.0165, height: 0.013 };

export const RINGS = racingArena.length;
export { PHOTOS };
export const PHOTO = (Math.PI * 2) / PHOTOS;
export const RINGS_INNER = 1.33;
export const RINGS_OUTER = 2.825;
/** Share of the way from one ring to the next that is ring. The gap is a little wider than in the skeleton: with a lamp
 *  of this size a thinner one casts no clear stripe. */
const SOLID = 0.172 / 0.2205;
const PITCH = (RINGS_OUTER - RINGS_INNER) / (RINGS - 1 + SOLID);
/** `y`: top of the rings over the middle of the globe, at the start. */
export const RING = { inner: RINGS_INNER, width: PITCH * SOLID, pitch: PITCH, y: 0.014, thickness: 0.03 };
export const ringInner = (i: number) => RING.inner + i * RING.pitch;
export const ringMiddle = (i: number) => ringInner(i) + RING.width / 2;
/** Photos lying on a ring. */
export const PRINT = { height: RING.width - 0.016, seam: 0.009, thickness: 0.004 };

/** How many papers can throw a shadow at the same time: the old runs on the table, the sheets, and a few in the hand. */
export const PLATES = olderRuns.length + 12;

/** Lean of the axis at the start: rotation around z. */
export const LEAN = -0.24;
export const AXIS = { half: 1.55, radius: 0.028 };
/** Place of the clamp along the axis. */
export const CLAMP = -1.4;

export const BASE = { top: -1.92, topRadius: 1.25, bottomRadius: 1.35 };
export const COLUMN = { top: -1.25, topRadius: 0.075, bottomRadius: 0.1 };
export const baseRadius = (y: number) =>
  BASE.bottomRadius + ((y - FLOOR) / (BASE.top - FLOOR)) * (BASE.topRadius - BASE.bottomRadius);
/** The black ring on top of the column, where the globe rests like a ball. `y`: where they touch. */
export const CUP = { radius: 0.5, y: -Math.sqrt(1 - 0.5 ** 2), rim: 0.03 };

/** Front of the drawer: a slice of the side of the base, centred on +z. `half` in radians. */
export const DRAWER = { half: 0.5, low: -2.125, high: -1.985, travel: 1.15 };

export const CRANK = { x: 1, z: 0.6, y: -1.845, arm: 0.21, armRadius: 0.026, grip: 0.07, gripLow: -1.88, gripHigh: -1.66, rest: 0.7 };

/** Up along something that leans by a rotation around z. */
export const axisOf = (lean: number) => new Vector3(-Math.sin(lean), Math.cos(lean), 0);
