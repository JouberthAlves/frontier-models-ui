import { PHOTOS } from '../lib/lap';

// The photos of a ring may crowd at its back and leave the ones in front more room, like a hand of cards that opens.
// `glsl/rings.ts` says the same to the GPU.

/** Share of half a turn, from the front, in which they have that room. Past it they crowd. */
const FRONT = 0.42;
/** How softly one becomes the other. */
export const SOFT = 0.03;

/** The four numbers of a fan: room of a photo in front (1: as if all shared the ring evenly), share of half the lap
 *  where the front ends, how much it closes there, and what that adds at the very front. */
export type Fan = [room: number, end: number, close: number, first: number];

const ramp = (t: number) => (t + Math.hypot(t, SOFT)) / 2;

export function fanOf(room: number): Fan {
  const end = FRONT / room;
  const close = (1 - room) / (ramp(1 - end) - ramp(-end)) / 2;
  return [room, end, close, 2 * close * ramp(-end)];
}

/** Angle from the front of the photo that is `slot` photos away from it: -20 to 20. */
export function fanAngle([room, end, close, first]: Fan, slot: number): number {
  const x = (2 * Math.abs(slot)) / PHOTOS;
  const t = x - end;
  return Math.sign(slot) * Math.PI * (room * x + close * (t + Math.hypot(t, SOFT)) - first);
}

/** The same for the edge of a photo, which at the very back lies past the half of the lap. */
export function fanEdge(fan: Fan, slot: number): number {
  const side = Math.sign(slot);
  return Math.abs(slot) > PHOTOS / 2 ? side * 2 * Math.PI + fanAngle(fan, slot - side * PHOTOS) : fanAngle(fan, slot);
}

/** The other way: how many photos away from the front an angle is. */
export function fanSlot([room, end, close, first]: Fan, angle: number): number {
  const q = Math.abs(angle) / Math.PI - room * end + first;
  const m = room + close;
  const n = m * m - close * close;
  const t = (q * m + Math.sqrt(Math.max(0, q * q * m * m - n * (q * q - (close * SOFT) ** 2)))) / n;
  return (Math.sign(angle) * (t + end) * PHOTOS) / 2;
}
