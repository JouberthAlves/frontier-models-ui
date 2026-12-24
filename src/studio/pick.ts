import { Vector3, type Mesh } from 'three';
import type { Camera } from './camera';
import type { LightUniforms } from './lamp';
import { TAU } from '../lib/math';
import { BASE, DRAWER, FLOOR, RING, RINGS } from './measures';
import { globeTurn, wedgeAt, type Pose } from './pose';
import { hinge, photoUnder, ringEdges, standing } from './rings';
import type { Target } from './types';

/** A finger covers this much, in px: small pieces answer at least this far from their middle. */
const FINGER = 22;

/** Something under the pointer, at a distance from the lens. The nearest offer wins; Infinity is none. */
export type Offer = (distance: number, make: () => Target) => void;

const [at, right, up, face, along] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
/** Distance to a flat paper along a line of sight, or Infinity. Size in units of the mesh. */
export function hitPaper(mesh: Mesh, width: number, height: number, eye: Vector3, ray: Vector3): number {
  at.setFromMatrixPosition(mesh.matrixWorld);
  right.setFromMatrixColumn(mesh.matrixWorld, 0);
  up.setFromMatrixColumn(mesh.matrixWorld, 1);
  const t = at.sub(eye).dot(face.crossVectors(right, up)) / ray.dot(face);
  if (!(t > 0)) return Infinity;
  along.copy(ray).multiplyScalar(t).sub(at);
  const inside = Math.abs(along.dot(right)) / right.lengthSq() <= width / 2 && Math.abs(along.dot(up)) / up.lengthSq() <= height / 2;
  return inside ? t : Infinity;
}

/** Which piece is under a px of the page. The pieces are simple shapes, so it is a few lines of geometry instead of a
 *  search through triangles. */
export function createPick(camera: Camera, light: LightUniforms, pose: Pose) {
  const eye = camera.lens.position;
  const ray = new Vector3();
  const hit = new Vector3();
  const rod = new Vector3();
  const from = new Vector3();

  let lastAround = 0;

  const go = (t: number) => hit.copy(ray).multiplyScalar(t).add(eye);

  /** Distance along the ray where it passes a capsule closer than `reach`, or Infinity. */
  function capsule(i: number, reach: number): number {
    const [a, b] = [light.uRodA.value[i], light.uRodB.value[i]];
    rod.set(b.x - a.x, b.y - a.y, b.z - a.z);
    from.copy(eye).sub(hit.set(a.x, a.y, a.z));
    const [m, n, k, q] = [rod.dot(rod), rod.dot(ray), from.dot(ray), from.dot(rod)];
    const s = Math.min(1, Math.max(0, (q - n * k) / Math.max(m - n * n, 1e-5)));
    const t = n * s - k;
    const past = from.addScaledVector(ray, t).addScaledVector(rod, -s).length();
    return t > 0 && past < reach ? t : Infinity;
  }

  function ball(): number {
    from.copy(eye).sub(light.uBall.value);
    const b = from.dot(ray);
    const c = from.dot(from) - 1;
    return b * b > c ? -b - Math.sqrt(b * b - c) : Infinity;
  }

  /** Angle of a point from the photo in front, to the right. */
  const ringAngle = (point: Vector3) => {
    const angle = Math.atan2(point.x * Math.cos(pose.ringLean) + point.y * Math.sin(pose.ringLean), point.z) - pose.ringTurn;
    return angle - TAU * Math.round(angle / TAU);
  };

  /** Where the ray crosses the plane of the rings, at a height over their middle one. */
  function onPlane(height: number) {
    const axis = light.uRingAxis.value;
    from.copy(light.uRingCentre.value).addScaledVector(axis, height);
    const t = axis.dot(at.subVectors(from, eye)) / axis.dot(ray);
    go(t).sub(from);
    return { t, r: hit.length(), angle: ringAngle(hit) };
  }
  /** The side of a photo that stands: where the ray meets the wall of its ring, from the front. */
  function onWall(ring: number, offer: Offer) {
    const place = pose.rings[ring];
    const axis = light.uRingAxis.value;
    const foot = hinge(ring, place);
    from.copy(eye).sub(light.uRingCentre.value);
    const [high, lean] = [from.dot(axis), ray.dot(axis)];
    from.addScaledVector(axis, -high);
    along.copy(ray).addScaledVector(axis, -lean);
    const [a, b, c] = [along.dot(along), from.dot(along), from.dot(from) - foot * foot];
    if (b * b < a * c) return;
    const t = (-b - Math.sqrt(b * b - a * c)) / a;
    const y = high + lean * t - light.uRing.value[ring].x;
    const angle = ringAngle(hit.copy(along).multiplyScalar(t).add(from));
    if (y > 0 && y < place.tall * standing(place, pose.arc, angle)) offer(t, () => ({ kind: 'ring', index: ring, photo: photoUnder(pose, ring, angle) }));
  }
  function rings(offer: Offer) {
    const gap = (RING.pitch - RING.width) / 2;
    for (let i = 0; i < RINGS; i++) {
      const height = light.uRing.value[i].x;
      const { raised } = pose.rings[i];
      const [inner, outer] = ringEdges(pose, i);
      // A ring that rises under the pointer still answers where it lay: it must not slip away from the hand.
      for (const level of raised ? [height, height - raised] : [height]) {
        const { t, r, angle } = onPlane(level);
        if (r > inner - gap && r < outer + gap) offer(t, () => ({ kind: 'ring', index: i, photo: photoUnder(pose, i, angle) }));
      }
      if (pose.rings[i].stand > 0) onWall(i, offer);
    }
  }

  function base(): number {
    const top = (BASE.top - eye.y) / ray.y;
    if (top > 0 && Math.hypot(go(top).x, hit.z) < BASE.topRadius) return top;
    const a = ray.x ** 2 + ray.z ** 2;
    const b = eye.x * ray.x + eye.z * ray.z;
    const c = eye.x ** 2 + eye.z ** 2 - ((BASE.topRadius + BASE.bottomRadius) / 2) ** 2;
    if (b * b < a * c) return Infinity;
    const t = (-b - Math.sqrt(b * b - a * c)) / a;
    const { y } = go(t);
    return t > 0 && y > FLOOR && y < BASE.top ? t : Infinity;
  }
  /** The front of the drawer and its tray, once it came out. */
  function drawer(): number {
    if (pose.drawer < 0.1) return Infinity;
    const t = (DRAWER.high - eye.y) / ray.y;
    const { x, z } = go(t);
    const out = pose.drawer * DRAWER.travel;
    return t > 0 && Math.abs(x) < BASE.bottomRadius * Math.sin(DRAWER.half) && z > 0.9 && z < BASE.bottomRadius + out + 0.03 ? t : Infinity;
  }

  return {
    /** Of the rings at rest or lying in one plane: distance, radius, and angle from the front, to the right. */
    onRings(x: number, y: number) {
      camera.ray(x, y, ray);
      return onPlane(0);
    },
    /** Angle of the pointer around the crank, on the level of its arm. Over the horizon that level is behind the lens:
     *  the crank waits where it was. */
    onCrank(x: number, y: number): number {
      camera.ray(x, y, ray);
      const pivot = light.uRodA.value[3];
      const t = (pivot.y - eye.y) / ray.y;
      if (!(t > 0)) return lastAround;
      go(t);
      lastAround = Math.atan2(hit.z - pivot.z, hit.x - pivot.x);
      return lastAround;
    },
    /** `own`: what the current place has there besides the shared pieces. */
    at(x: number, y: number, own?: (eye: Vector3, ray: Vector3, offer: Offer) => void): Target {
      camera.ray(x, y, ray);
      const finger = (FINGER * camera.distance) / camera.focal;
      let best = Infinity;
      let target: Target = { kind: 'table' };
      const offer: Offer = (distance, make) => {
        if (!(distance > 0) || distance >= best) return;
        best = distance;
        target = make();
      };
      offer(ball(), () => {
        // The wedge by the longitude of the point, whatever way the globe leans.
        const point = go(best).sub(light.uBall.value);
        const across = point.x * Math.cos(pose.lean) + point.y * Math.sin(pose.lean);
        return { kind: 'wedge', index: wedgeAt(Math.atan2(across, point.z) - globeTurn(pose.globe)) };
      });
      rings(offer);
      offer(Math.min(base(), drawer()), () => ({ kind: 'drawer' }));
      own?.(eye, ray, offer);
      // The crank stands out from the base and is small: it wins over what is right behind it.
      offer(Math.min(capsule(4, Math.max(0.1, finger)), capsule(3, Math.max(0.06, finger * 0.7))) - 0.3, () => ({ kind: 'crank' }));
      return target;
    }
  };
}
export type Pick = ReturnType<typeof createPick>;
