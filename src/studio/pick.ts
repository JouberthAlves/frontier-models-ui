import { Vector3 } from 'three';
import { mod } from '../lib/math';
import type { Camera } from './camera';
import type { LightUniforms } from './lamp';
import { BASE, FLOOR, PHOTO, PHOTOS, RING, ringInner, RINGS, RINGS_OUTER } from './measures';
import { globeTurn, wedgeAt, type Pose } from './model';
import type { Target } from './types';

/** A finger covers this much, in px: small pieces answer at least this far from their middle. */
const FINGER = 22;

/** Which piece is under a px of the page. The pieces are simple shapes, so it is a few lines of geometry instead of a
 *  search through triangles. */
export function createPick(camera: Camera, light: LightUniforms, pose: Pose) {
  const ray = new Vector3();
  const hit = new Vector3();
  const rod = new Vector3();
  const from = new Vector3();

  const along = (t: number) => hit.copy(ray).multiplyScalar(t).add(camera.lens.position);

  /** Distance along the ray where it passes a capsule closer than `reach`, or Infinity. */
  function capsule(i: number, reach: number): number {
    const [a, b] = [light.uRodA.value[i], light.uRodB.value[i]];
    rod.set(b.x - a.x, b.y - a.y, b.z - a.z);
    from.copy(camera.lens.position).sub(hit.set(a.x, a.y, a.z));
    const [m, n, k, q] = [rod.dot(rod), rod.dot(ray), from.dot(ray), from.dot(rod)];
    const s = Math.min(1, Math.max(0, (q - n * k) / Math.max(m - n * n, 1e-5)));
    const t = n * s - k;
    const past = from.addScaledVector(ray, t).addScaledVector(rod, -s).length();
    return t > 0 && past < reach ? t : Infinity;
  }

  function ball(): number {
    const eye = camera.lens.position;
    const b = eye.dot(ray);
    const c = eye.dot(eye) - 1;
    return b * b > c ? -b - Math.sqrt(b * b - c) : Infinity;
  }

  /** Where the ray crosses the plane of the rings: distance, radius and angle from the front, to the right. */
  function onRings(x: number, y: number) {
    camera.ray(x, y, ray);
    const axis = light.uRingAxis.value;
    const t = axis.dot(from.copy(light.uRingCentre.value).sub(camera.lens.position)) / axis.dot(ray);
    along(t).sub(light.uRingCentre.value);
    const { lean } = pose;
    const across = hit.x * Math.cos(lean) + hit.y * Math.sin(lean);
    return { t, r: hit.length(), angle: Math.atan2(across, hit.z) };
  }

  function base(): number {
    const eye = camera.lens.position;
    const top = (BASE.top - eye.y) / ray.y;
    if (top > 0 && Math.hypot(along(top).x, hit.z) < BASE.topRadius) return top;
    const a = ray.x ** 2 + ray.z ** 2;
    const b = eye.x * ray.x + eye.z * ray.z;
    const c = eye.x ** 2 + eye.z ** 2 - ((BASE.topRadius + BASE.bottomRadius) / 2) ** 2;
    if (b * b < a * c) return Infinity;
    const t = (-b - Math.sqrt(b * b - a * c)) / a;
    const { y } = along(t);
    return t > 0 && y > FLOOR && y < BASE.top ? t : Infinity;
  }

  return {
    onRings,
    /** Angle of the pointer around the crank, on the level of its arm. */
    onCrank(x: number, y: number): number {
      camera.ray(x, y, ray);
      const pivot = light.uRodA.value[3];
      along((pivot.y - camera.lens.position.y) / ray.y);
      return Math.atan2(hit.z - pivot.z, hit.x - pivot.x);
    },
    at(x: number, y: number): Target {
      const { t, r, angle } = onRings(x, y);
      const finger = (FINGER * camera.distance) / camera.focal;
      let best = Infinity;
      let target: Target = { kind: 'table' };
      const offer = (distance: number, make: () => Target) => {
        if (distance <= 0 || distance >= best) return;
        best = distance;
        target = make();
      };
      offer(ball(), () => {
        const { lean } = pose;
        const point = along(best);
        const across = point.x * Math.cos(lean) + point.y * Math.sin(lean);
        return { kind: 'wedge', index: wedgeAt(Math.atan2(across, point.z) - globeTurn(pose)) };
      });
      if (r > RING.inner - 0.03 && r < RINGS_OUTER + 0.03)
        offer(t, () => ({
          kind: 'ring',
          index: Math.min(RINGS - 1, Math.max(0, Math.floor((r - ringInner(0) + (RING.pitch - RING.width) / 2) / RING.pitch))),
          photo: mod(Math.round(pose.lap + angle / PHOTO), PHOTOS)
        }));
      offer(base(), () => ({ kind: 'drawer' }));
      // The crank stands out from the base and is small: it wins over what is right behind it.
      offer(Math.min(capsule(4, Math.max(0.1, finger)), capsule(3, Math.max(0.06, finger * 0.7))) - 0.3, () => ({ kind: 'crank' }));
      return target;
    }
  };
}
export type Pick = ReturnType<typeof createPick>;
