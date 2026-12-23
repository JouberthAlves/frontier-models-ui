import { clamp01, RAD } from '../../lib/math';

/** Three numbers in the axes of the camera: to the right of the picture, up in it, and to the visitor. */
export type Vec = [number, number, number];
/** Rows of a rotation. */
export type Turn = [Vec, Vec, Vec];

export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: Vec): Vec => {
  const long = Math.hypot(...a) || 1;
  return [a[0] / long, a[1] / long, a[2] / long];
};
const apply = (m: Turn, v: Vec): Vec => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
/** The other way around: for a rotation, its inverse. */
export const flip = ([a, b, c]: Turn): Turn => [[a[0], b[0], c[0]], [a[1], b[1], c[1]], [a[2], b[2], c[2]]];
function multiply(a: Turn, b: Turn): Turn {
  const [x, y, z] = flip(b);
  return a.map(row => [dot(row, x), dot(row, y), dot(row, z)]) as Turn;
}
function around([x, y, z]: Vec, angle: number): Turn {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const k = 1 - c;
  return [
    [c + x * x * k, x * y * k - z * s, x * z * k + y * s],
    [y * x * k + z * s, c + y * y * k, y * z * k - x * s],
    [z * x * k - y * s, z * y * k + x * s, c + z * z * k]
  ];
}

/** Which way a planet stands, turned and tilted by the hand: the same as `standing` in studio/places/planet.ts, seen from
 *  the camera. `pose`: planet to view. `upright`: the vertical of the studio. `lean`: the most its rings may lean. */
export function standing(pose: number[], turn: number, tilt: number, upright: Vec, lean: number | null): Turn {
  const [a, b, c, d, e, f, g, h, i] = pose;
  const out = multiply(around([1, 0, 0], tilt), multiply(around([0, 1, 0], turn), [[a, b, c], [d, e, f], [g, h, i]]));
  if (lean === null) return out;
  const north = apply(out, [0, 1, 0]);
  const by = Math.acos(clamp01(dot(north, upright)));
  return by > lean ? multiply(around(unit(cross(north, upright)), by - lean), out) : out;
}

/** How much lower a flat planet sits on the ring that holds it, in radii: it touches where it is widest. The same as
 *  `seat` in studio/places/planet.ts, for a ball pressed along `north`. */
export function seat(flat: number, north: Vec, upright: Vec, cup: { radius: number; y: number }): number {
  if (flat === 1) return 0;
  const side = unit(cross(upright, [0, 0, 1]));
  const front = cross(side, upright);
  // Points of the surface: |p|² + k (p·north)² = 1.
  const k = 1 / (flat * flat) - 1;
  const high = dot(north, upright);
  let highest = -Infinity;
  for (let i = 0; i < 24; i++) {
    const angle = i * 15 * RAD;
    const at = dot(north, side) * cup.radius * Math.sin(angle) + dot(north, front) * cup.radius * Math.cos(angle);
    const [a, b, c] = [1 + k * high * high, 2 * k * high * at, cup.radius ** 2 + k * at * at - 1];
    highest = Math.max(highest, cup.y - (-b - Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a));
  }
  return highest;
}
