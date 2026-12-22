import data from '../data/archive.json';
import { TAU } from './math';

// The one room of the site. Unit: radius of the globe. The maquette stands at the origin.
const inArena = (benchmark: string) => data.runs.filter(run => run.benchmark === benchmark && run.category === 'current').length;

/** One ring of the maquette and one row of the band per game; one wedge of the globe per author. */
export const GAMES = inArena('racing');
export const AUTHORS = inArena('orbitarium');

export const PHOTOS = 40;
export const PHOTO_STEP = TAU / PHOTOS;
export const WEDGE = TAU / AUTHORS;
export const PHOTO_ASPECT = 16 / 9;

export const RING_WIDTH = 0.17;
export const RING_GAP = 0.035;
export const ringInner = (i: number) => 1.42 + i * (RING_WIDTH + RING_GAP);
/** Outer edge of the last ring. */
export const RIM = ringInner(GAMES - 1) + RING_WIDTH;
/** Half length of the axis of the globe. */
export const AXIS = 1.5;
/** Tilt of globe and rings, so someone standing sees and reaches every ring. */
export const TILT_X = 0.2;
export const TILT_Z = -0.24;

export const DOME_RADIUS = 9.2;
export const FLOOR_Y = -2.08;
export const FOOT_RADIUS = 1.3;
/** The water stands over the foot of the maquette, right under the rings: that is what shows it from the
 *  height of the visitor. A stone curb, a little higher, goes from its edge to the wall. */
export const WATER_Y = -1.12;
export const WATER_RADIUS = 8.42;
export const CURB_Y = WATER_Y + 0.07;

export const FOV = 62;
export const TAN_HALF_FOV = Math.tan(((FOV / 2) * Math.PI) / 180);

/** Side by side of the circuits drawing, in metres: all seven at the same scale. */
export const TRACK_SIZE = { w: 1380, h: 1190 };
export const TRACK_ASPECT = TRACK_SIZE.w / TRACK_SIZE.h;

/** Below this width the interface stacks: three rows in racing, actions over the console. */
export const NARROW = 860;
/** Below this height a narrow window is a phone on its side, with the console beside the stage. */
export const LOW = 500;
