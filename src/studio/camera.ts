import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { clamp01, easeInOut } from '../lib/math';
import { mixShots, type Shot } from './places';

/** A long lens, as in the photo of a product. */
export const FOV = 26;
const TRIP = 1.1;

/** The camera and its trips. Everything is said as where a point of the model falls on the page, so a trip never
 *  loses its subject whatever the window. */
export function createCamera() {
  const lens = new PerspectiveCamera(FOV, 1, 0.5, 90);
  const [back, right, up, at] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const basis = new Matrix4();
  let size = { width: 1, height: 1 };
  let from: Shot | null = null;
  let to: Shot | null = null;
  let shown: Shot | null = null;
  let gone = 1;
  let distance = 10;

  const focal = () => size.height / 2 / Math.tan((FOV * Math.PI) / 360);

  function place(shot: Shot, lift: number) {
    const { width, height } = size;
    const el = Math.min(Math.PI / 2, shot.el + lift);
    back.set(Math.cos(el) * Math.sin(shot.az), Math.sin(el), Math.cos(el) * Math.cos(shot.az));
    right.set(Math.cos(shot.az), 0, -Math.sin(shot.az));
    up.crossVectors(back, right);
    distance = focal() / shot.scale;
    const across = (shot.x - width / 2) / focal();
    const above = (height / 2 - shot.y) / focal();
    at.copy(back).addScaledVector(right, -across).addScaledVector(up, -above).multiplyScalar(distance).add(shot.target);
    lens.aspect = width / height;
    lens.position.copy(at);
    lens.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, back));
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld();
    shown = shot;
  }

  const point = new Vector3();
  return {
    lens,
    right,
    up,
    back,
    get distance() {
      return distance;
    },
    /** Of the lens, in px of the page: px = focal * size / distance. */
    get focal() {
      return focal();
    },
    resize(width: number, height: number) {
      size = { width, height };
    },
    /** Goes to a shot: at once, or in a trip. */
    go(shot: Shot, travel: boolean) {
      from = travel && shown ? shown : null;
      to = shot;
      gone = from ? 0 : 1;
    },
    /** Same place, other window: nothing travels. */
    settle(shot: Shot) {
      to = shot;
      if (gone >= 1) from = null;
    },
    /** 0 to 1 along the trip. */
    get progress() {
      return gone;
    },
    /** Advances the trip. `lift`: radians the camera is raised by the menu. `held`: a shot that overrides it. */
    step(dt: number, lift: number, held: Shot | null): boolean {
      if (gone < 1) gone = clamp01(gone + dt / TRIP);
      if (held) place(held, 0);
      else if (to) place(from && gone < 1 ? mixShots(from, to, easeInOut(gone)) : to, lift);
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
    }
  };
}
export type Camera = ReturnType<typeof createCamera>;
