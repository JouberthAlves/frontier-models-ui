import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { clamp01, easeInOut } from '../lib/math';
import { focalOf, FOV, mixShots, type Shot } from './shots';

/** Seconds of a journey between two places. */
export const TRIP = 1.1;
/** How far the lens sees, in units of the studio. */
const FAR = 90;
/** A journey cut halfway keeps some of its speed for about this long, in seconds: the camera never brakes at once. */
const RUN_ON = 0.16;

const copyShot = (shot: Shot): Shot => ({ ...shot, target: shot.target.clone() });

/** The camera and its trips. Everything is said as where a point of the studio falls on the page, so a trip never
 *  loses its subject whatever the window. */
export function createCamera() {
  const lens = new PerspectiveCamera(FOV, 1, 0.5, FAR);
  const [back, right, up, at] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const basis = new Matrix4();
  let size = { width: 1, height: 1 };
  let from: Shot | null = null;
  /** The two last shots and the time between them: the speed a new trip starts with. */
  let shown: Shot | null = null;
  let before: Shot | null = null;
  let between = 1;
  let carried: { from: Shot; to: Shot; over: number } | null = null;
  let gone = 1;
  let distance = 10;

  const focal = () => focalOf(size.height);

  function place(shot: Shot) {
    const { width, height } = size;
    const el = Math.min(Math.PI / 2, shot.el);
    back.set(Math.cos(el) * Math.sin(shot.az), Math.sin(el), Math.cos(el) * Math.cos(shot.az));
    right.set(Math.cos(shot.az), 0, -Math.sin(shot.az));
    up.crossVectors(back, right);
    distance = focal() / shot.scale;
    const across = (shot.x - width / 2) / focal();
    const above = (height / 2 - shot.y) / focal();
    at.copy(back).addScaledVector(right, -across).addScaledVector(up, -above).multiplyScalar(distance).add(shot.target);
    lens.aspect = width / height;
    // From far back in a small window the backdrop has to stay in sight.
    lens.far = Math.max(FAR, distance * 4);
    lens.position.copy(at);
    lens.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, back));
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld();
  }

  /** Where the trip started, moved on by what was left of the speed. */
  function start(since: number): Shot {
    if (!from) throw new Error('No trip');
    if (!carried) return from;
    const on = (RUN_ON * (1 - Math.exp(-since / RUN_ON))) / carried.over;
    const step = mixShots(carried.from, carried.to, 1 + on);
    return { ...step, scale: Math.max(1, step.scale) };
  }

  const point = new Vector3();
  return {
    lens,
    right,
    up,
    back,
    /** From the lens to the point the shot is about. */
    get distance() {
      return distance;
    },
    /** Of the lens, in px of the page: px = focal * size / distance. */
    get focal() {
      return focal();
    },
    get size() {
      return size;
    },
    resize(width: number, height: number) {
      size = { width, height };
    },
    /** The next shots are of another place: at once, or in a trip. */
    go(travel: boolean) {
      from = travel && shown ? copyShot(shown) : null;
      carried = from && gone < 1 && before && shown ? { from: before, to: from, over: between } : null;
      gone = from ? 0 : 1;
    },
    /** Advances the trip towards `to`, which may itself move. `held`: a shot that overrides it. */
    step(dt: number, to: Shot, held: Shot | null): boolean {
      if (gone < 1) gone = clamp01(gone + dt / TRIP);
      if (gone >= 1) from = null;
      const shot = held ?? (from ? mixShots(start(gone * TRIP), to, easeInOut(gone)) : to);
      place(shot);
      if (dt > 0) {
        before = shown;
        between = dt;
      }
      shown = copyShot(shot);
      return gone < 1;
    },
    /** Point of the studio to px of the page. */
    project(v: Vector3): { x: number; y: number } {
      point.copy(v).project(lens);
      return { x: ((point.x + 1) / 2) * size.width, y: ((1 - point.y) / 2) * size.height };
    },
    /** Line of sight through a px of the page. */
    ray(x: number, y: number, out: Vector3): Vector3 {
      return out
        .copy(back)
        .negate()
        .addScaledVector(right, (x - size.width / 2) / focal())
        .addScaledVector(up, (size.height / 2 - y) / focal())
        .normalize();
    },
    /** Point of the studio behind a px of the page, at a depth from the lens. There 1 unit is `focal / depth` px. */
    at(x: number, y: number, depth: number, out: Vector3): Vector3 {
      return out
        .copy(lens.position)
        .addScaledVector(back, -depth)
        .addScaledVector(right, ((x - size.width / 2) * depth) / focal())
        .addScaledVector(up, ((size.height / 2 - y) * depth) / focal());
    }
  };
}
export type Camera = ReturnType<typeof createCamera>;
