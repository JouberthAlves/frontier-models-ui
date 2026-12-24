import { Vector3 } from 'three';
import { clamp01, mix, mod, smooth } from '../lib/math';
import { fanAngle, fanEdge, fanOf, fanSlot } from './fan';
import { PHOTO, PHOTOS, PRINT, RING, ringInner, ringMiddle, RINGS } from './measures';
import type { Pose, RingPose } from './pose';

// Where the photos of the rings are, for whatever is not a shader: the hand, the page, a print that leaves its ring.
// `glsl/rings.ts` and `glsl/prints.ts` say the same to the GPU.

/** How late the last photo stands up after the first, as a share of the movement. */
export const WAVE = 0.9;
/** Radians over which a photo that turns past the end of the arc lies down. */
export const EDGE = PHOTO;
/** Photos that stand are prints on a ledge: they lean back by this much, leave the edge of the ring free in front, and
 *  a little air between two of them. */
export const LEANS_BACK = 0.12;
export const SETBACK = 0.03;
export const GAP = 0.03;
/** Each one also turns towards the visitor by this share of its angle: away from the lamp it still catches the light. */
export const TURNS = 0.42;
/** Cream around the picture of a print that stands, over its height. */
export const CREAM = 0.034;
/** What the photo in front of the elected row does: it grows by this share and comes forward. */
export const FIRST = { larger: 0.08, forward: 0.07 };
/** How far the hand raises a print from the ledge. */
export const LIFT = 0.045;
/** Nobody stands forty prints perfectly: turn, lean and tilt, in radians. */
export const HAND = { turn: 0.035, lean: 0.02, tilt: 0.011 };

/** A photo stands on this radius: the outer edge of the place where it lay. */
export const hinge = (i: number, { grow }: RingPose) => ringMiddle(i) + PRINT.height / 2 + grow;

/** 0: lies, 1: stands. `angle`: from the front of the model, to the right, within half a turn. */
export function standing({ stand }: RingPose, [from, to]: Pose['arc'], angle: number): number {
  if (!stand) return 0;
  const along = clamp01((angle - from) / (to - from));
  const inside = smooth((angle - from) / EDGE + 0.5) * (1 - smooth((angle - to) / EDGE + 0.5));
  return smooth(stand * (1 + WAVE) - along * WAVE) * inside;
}

/** How many photos away from the one in front, -20 to 20. `photo` counts from the start of the lap, like `pose.lap`. */
const slotOf = (pose: Pose, photo: number) => mod(photo - pose.lap + PHOTOS / 2, PHOTOS) - PHOTOS / 2;
/** Photo of a ring at an angle from the front. */
export const photoUnder = (pose: Pose, ring: number, angle: number) => mod(Math.round(pose.lap + fanSlot(fanOf(pose.rings[ring].fan), angle)), PHOTOS);

/** Where a photo is: the middle of its face, unit vectors to the right of the picture, up in it and out of it. */
interface PhotoFrame {
  middle: Vector3;
  right: Vector3;
  up: Vector3;
  out: Vector3;
  width: number;
  height: number;
}
export const photoFrame = (): PhotoFrame => ({ middle: new Vector3(), right: new Vector3(), up: new Vector3(), out: new Vector3(), width: 0, height: 0 });

const LEANS = new Vector3(0, 0, 1);

/** Point of a ring in the studio. `angle`: from the photo in front; `height`: along the axis of the rings. */
export const ringPoint = (pose: Pose, r: number, angle: number, height: number, out: Vector3): Vector3 =>
  out.set(r * Math.sin(angle + pose.ringTurn), height, r * Math.cos(angle + pose.ringTurn)).applyAxisAngle(LEANS, pose.ringLean);

/** Two numbers from -1 to 1 that are always the same for a photo. */
const chance = (photo: number, ring: number, a: number, b: number) => mod(photo * a + ring * b, 1) * 2 - 1;

export function writePhoto(pose: Pose, ring: number, photo: number, frame: PhotoFrame): PhotoFrame {
  const place = pose.rings[ring];
  const slot = slotOf(pose, photo);
  const fan = fanOf(place.fan);
  const angle = fanAngle(fan, slot);
  const up = standing(place, pose.arc, angle);
  const first = place.elected * up * smooth(1 - Math.abs(slot));
  const free = up * (1 - first);
  const index = mod(Math.round(photo), PHOTOS);
  const [one, two] = [chance(index, ring, 0.618, 0.354), chance(index, ring, 0.755, 0.57)];
  const r = hinge(ring, place);
  const size = 1 + FIRST.larger * first;
  frame.height = mix(PRINT.height, place.tall, up) * size;
  frame.width = Math.max(0, r * (fanEdge(fan, slot + 0.5) - fanEdge(fan, slot - 0.5)) - mix((PRINT.seam * r) / ringMiddle(ring), GAP, up)) * size;
  const turn = pose.ringTurn + angle * (1 - TURNS * up) + HAND.turn * one * free;
  const rise = (up * Math.PI) / 2 - up * LEANS_BACK - HAND.lean * two * free;
  const [c, s] = [Math.cos(rise), Math.sin(rise)];
  const [x, z] = [Math.sin(turn), Math.cos(turn)];
  frame.right.set(z, 0, -x);
  frame.up.set(-x * c, s, -z * c);
  const tilt = HAND.tilt * two * free;
  frame.out.crossVectors(frame.right, frame.up);
  frame.right.applyAxisAngle(frame.out, tilt);
  frame.up.applyAxisAngle(frame.out, tilt);
  ringPoint(pose, r - SETBACK * up + FIRST.forward * first, angle, place.height, frame.middle);
  for (const way of [frame.right, frame.up, frame.out]) way.applyAxisAngle(LEANS, pose.ringLean);
  const [a, some, b, more] = place.lifts;
  const lift = LIFT * up * ((index === a ? some : 0) + (index === b ? more : 0));
  frame.middle.addScaledVector(frame.up, frame.height / 2 + lift).addScaledVector(frame.out, PRINT.thickness);
  return frame;
}

/** Edges of a ring as it is now. */
export const ringEdges = (pose: Pose, i: number): [inner: number, outer: number] => {
  const inner = ringInner(i) + pose.rings[i].grow;
  return [inner, inner + RING.width];
};
/** The ring furthest out, and its radius. */
export const reachOf = (pose: Pose) => pose.rings.reduce((far, _, i) => Math.max(far, ringEdges(pose, i)[1]), 0);
/** Height of the rings, taken together. */
export const levelOf = (pose: Pose) => pose.rings.reduce((sum, ring) => sum + ring.height, 0) / RINGS;
/** 0: all in one plane, as at the start. 1: a hand or more between the first and the last. */
export function spreadOf(pose: Pose): number {
  const heights = pose.rings.map(ring => ring.height);
  return smooth((Math.max(...heights) - Math.min(...heights) - 0.04) / 0.4);
}
