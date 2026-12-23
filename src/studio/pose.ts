import { mix, mod, smooth } from '../lib/math';
import { CRANK, FIRST_WEDGE, FRONT_RIB, LEAN, RING, RINGS, WEDGE, WEDGES } from './measures';

/** One ring of photos. */
export interface RingPose {
  /** Its top, along the axis of the rings, from the middle of the globe. */
  height: number;
  /** How much of that is its answer to the pointer. */
  raised: number;
  /** Added to its radius: the ring opens, and stays as wide as it was. */
  grow: number;
  /** 0: the photos lie on the ring. 1: they stand on its outer edge and look out. In between, a wave goes from left
   *  to right. */
  stand: number;
  /** Height of a photo once it stands. */
  tall: number;
  /** 1: the elected row of the stands, whose first photo comes forward. */
  elected: number;
  /** Two photos that the hand raises from the ledge, each followed by how much: one comes as the other goes. */
  lifts: [one: number, much: number, other: number, much: number];
  /** The photo that left the ring, or -1. */
  gone: number;
  /** Room of the photos in front, over the one they have when all forty share the ring evenly: the others crowd at the
   *  back. */
  fan: number;
}

/** Where every shared piece is. Built again every frame: the model at rest, then what the hand and each place do to it. */
export interface Pose {
  /** Lean of the axis of the globe, around z. */
  lean: number;
  /** Turn of the globe around its axis. 0: the first wedge looks at the front. */
  globe: number;
  /** Once off the axis the globe may also tilt, towards the visitor. */
  tilt: number;
  /** The whole globe, over its place. */
  hop: number;
  /** 1: the axis goes through the globe. 0: it went back into the column, with its collars and its clamp. */
  axis: number;
  /** 0: there is no cup. 1: the column grew a black ring that holds the globe. */
  cup: number;
  /** 0: one slice per author. 1: a rib went across the globe and left one planet behind it. */
  peel: number;
  /** Photo in front, 0 to 40 and beyond. */
  lap: number;
  crank: number;
  /** 0 closed, 1 open. */
  drawer: number;
  /** Lean of the rings, which may leave the one of the axis. */
  ringLean: number;
  /** Turn of all the rings around their axis: which way the photo in front looks, from the front of the model. */
  ringTurn: number;
  rings: RingPose[];
  /** Angles from the front between which a photo may stand; one that turns past them lies down. */
  arc: [from: number, to: number];
  /** 0: a photo shows a close-up of its scene. 1: all of it. */
  whole: number;
}

export function createPose(): Pose {
  return rest({
    lean: 0, globe: 0, tilt: 0, hop: 0, axis: 1, cup: 0, peel: 0, lap: 0, crank: 0, drawer: 0, ringLean: 0, ringTurn: 0, arc: [0, 0], whole: 0,
    rings: Array.from({ length: RINGS }, () => ({ height: 0, raised: 0, grow: 0, stand: 0, tall: 0, elected: 0, lifts: [0, 0, 0, 0], gone: -1, fan: 1 }))
  });
}

/** The model as it is at the start. */
export function rest(pose: Pose): Pose {
  pose.lean = pose.ringLean = LEAN;
  pose.globe = pose.lap = pose.ringTurn = pose.tilt = pose.hop = pose.cup = pose.peel = pose.drawer = pose.whole = 0;
  pose.axis = 1;
  pose.crank = CRANK.rest;
  pose.arc[0] = -Math.PI;
  pose.arc[1] = Math.PI;
  for (const ring of pose.rings) {
    ring.height = RING.y;
    ring.raised = ring.grow = ring.stand = ring.elected = ring.lifts[1] = ring.lifts[3] = 0;
    ring.gone = -1;
    ring.tall = 0.2;
    ring.fan = 1;
  }
  return pose;
}

/** Share of a journey in which one piece moves: 0 before `from`, 1 after `to`, soft at both ends. */
export const part = (amount: number, from: number, to: number) => smooth((amount - from) / (to - from));

/* ---------- the globe ---------- */

/** Just out of sight behind the globe, as an angle from where the camera looks at it. */
const BEHIND = 1.72;
/** Where the rib that uncovers a planet stands, for a share of its way: out of sight at both ends. */
export const sweepAngle = (share: number) => mix(-BEHIND, BEHIND, share);

const middleOf = (wedge: number) => (wedge + 0.5) * WEDGE - Math.PI;
/** Where the middle of the front wedge looks, in radians from the front of the model: almost at the camera. */
export const FRONT = FRONT_RIB - WEDGE / 2;
/** Turn of the globe that brings a wedge to the front. */
export const turnTo = (wedge: number) => (FIRST_WEDGE - wedge) * WEDGE;
/** Rotation of the globe in its frame, for a turn. */
export const globeTurn = (turn: number) => turn + FRONT - middleOf(FIRST_WEDGE);
export const wedgeAt = (longitude: number) => mod(Math.floor((longitude + Math.PI) / WEDGE), WEDGES);
/** Which wedge is in front. */
export const frontWedge = (turn: number) => wedgeAt(FRONT - globeTurn(turn));
