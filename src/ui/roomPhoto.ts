import { focalOf, homeCamera } from '../dome/framing';
import { AXIS, RIM, ringInner, TILT_X, TILT_Z } from '../dome/geometry';
import { TAU } from '../dome/math';

type Point = [x: number, y: number, z: number];

/** Outline of rings, globe and axis in the photo: what stands in front of the projections. */
function silhouette(width: number, height: number) {
  const camera = homeCamera(width, height);
  const focal = focalOf(height);
  const [cos, sin] = [Math.cos(camera.pitch), Math.sin(camera.pitch)];
  const at = ([x, y, z]: Point) => {
    const depth = (camera.z - z) * cos + (y - camera.y) * sin;
    return [width / 2 + (x * focal) / depth, height / 2 - (((y - camera.y) * cos - (camera.z - z) * sin) * focal) / depth];
  };
  const tilted = (x: number, y: number, z: number): Point => {
    const [across, up] = [x * Math.cos(TILT_Z) - y * Math.sin(TILT_Z), x * Math.sin(TILT_Z) + y * Math.cos(TILT_Z)];
    return [across, up * Math.cos(TILT_X) - z * Math.sin(TILT_X), up * Math.sin(TILT_X) + z * Math.cos(TILT_X)];
  };
  const shape = (points: number[][]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;
  const around = (point: (cos: number, sin: number) => number[]) => shape(Array.from({ length: 72 }, (_, i) => point(Math.cos((i / 72) * TAU), Math.sin((i / 72) * TAU))));

  const ring = (radius: number) => around((c, s) => at(tilted(c * radius, 0, s * radius)));
  const [x, y] = at([0, 0, 0]);
  const r = focal / Math.sqrt(camera.distance ** 2 - 1);
  const [tipX, tipY] = at(tilted(0, AXIS, 0));
  const half = height * 0.003;
  const axis = shape([[x - half, y], [tipX - half, tipY], [tipX + half, tipY], [x + half, y]]);
  // The hole of the rings shows the wall, the globe in it does not: two shapes.
  return { rings: ring(RIM) + ring(ringInner(0)), globe: around((c, s) => [x + c * r, y + s * r]) + axis };
}

const photo = (file: string, width: number, height: number) => ({ src: import.meta.env.BASE_URL + file, width, height, ...silhouette(width, height) });

/** Photos of the 3D room at the start, lit and with nothing projected on the wall. What the eye sees depends
 *  only on the height of the window: a photo as wide as the widest one fits the others by losing its sides. */
export const roomPhotos = { wide: photo('room-1440.webp', 1950, 900), tall: photo('room-390.webp', 792, 1040) };
