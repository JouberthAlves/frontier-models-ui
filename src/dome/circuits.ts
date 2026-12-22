import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Object3D, Vector3 } from 'three';
import { arenaTracks } from '../data/tracks';
import { WATER_Y } from './geometry';
import { RAD } from './math';

/** Points per circuit, evenly spaced from the start line: smoother than the ones of the game. */
export const POINTS = 640;
/** Half length of the start line. */
const START_LINE = 0.08;

/** All circuits at the same scale (metres of the game → room), side by side in `current_arena` order:
 *  x, z and turn in degrees. A circuit without a place here stays out of the water. */
export interface CircuitMap {
  scale: number;
  places: [x: number, z: number, turn: number][];
}
// From the visitor's place only whole circuits show, one on each side of the maquette; the others are
// behind it or behind who looks. A narrower window has less water at the sides: the map shrinks, and the
// long circuit of the first game, turned to who looks, takes the right side.
const WIDE: CircuitMap = {
  scale: 1 / 208,
  places: [[5.3, 4.03, 49], [4.8, -0.95, 42], [-2.77, -4.65, 283], [-4.13, 4.29, 47], [1.37, -5.32, 125], [-3.9, -0.45, 215], [1.38, 4.44, 85]]
};
const MIDDLE: CircuitMap = {
  scale: 0.88 / 208,
  places: [[4.13, -0.55, 258], [4.9, 4.5, 49], [-2.77, -4.65, 283], [-4.13, 4.29, 47], [1, -5.32, 125], [-3.31, 0.04, 207], [1.38, 4.7, 85]]
};
const SQUARE: CircuitMap = {
  scale: 0.76 / 208,
  places: [[3.89, -0.57, 256], [4.6, 4.5, 49], [-2.77, -4.65, 283], [-4.13, 4.4, 47], [0.9, -5.32, 125], [-2.67, 0.37, 213], [1.2, 4.9, 85]]
};
// On an upright screen a whole circuit fits in front, down to a window 0.45 as wide as it is tall.
const PORTRAIT: CircuitMap = {
  scale: 0.485 / 208,
  places: [[4.07, 3.24, 232], [5.4, -0.6, 40], [-4.07, 3.24, 122], [5.6, -4, 220], [-2.26, -4.69, 18], [0.05, 2.35, 80], [-5.07, -1.16, 90]]
};

/** The map whose front circuits fit whole in the window, from the narrowest window each one serves. */
export function mapFor(width: number, height: number): CircuitMap {
  const shape = width / height;
  if (shape < 1) return PORTRAIT;
  return shape < 1.55 ? SQUARE : shape < 1.76 ? MIDDLE : WIDE;
}

/** Closed lines on the water, `POINTS` × xyz. */
export function layCircuits({ scale, places }: CircuitMap): Float32Array[] {
  const point = new Vector3();
  return arenaTracks.slice(0, places.length).map(({ p }, i) => {
    const [x, z, turn] = places[i];
    const middle = (axis: number) => {
      const values = p.map(at => at[axis]);
      return (Math.min(...values) + Math.max(...values)) / 2;
    };
    const midX = middle(0);
    const midZ = middle(1);
    const curve = new CatmullRomCurve3(p.map(at => new Vector3((at[0] - midX) * scale, 0, (at[1] - midZ) * scale).applyAxisAngle(Object3D.DEFAULT_UP, turn * RAD)), true);
    const line = new Float32Array(POINTS * 3);
    for (let k = 0; k < POINTS; k++) {
      curve.getPoint(k / POINTS, point);
      line.set([point.x + x, WATER_Y + 0.004, point.z + z], k * 3);
    }
    return line;
  });
}

/** Every circuit in one mesh, each with its start line across. The shader gives the ribbon its width. */
export function threadGeometry(circuits: Float32Array[]): BufferGeometry {
  const position: number[] = [];
  const along: number[] = [];
  const mark: number[] = [];
  const index: number[] = [];
  const quad = (a: number) => index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  circuits.forEach((line, i) => {
    const base = position.length / 3;
    for (let k = 0; k <= POINTS; k++) {
      const at = (k % POINTS) * 3;
      const next = ((k + 1) % POINTS) * 3;
      const before = ((k + POINTS - 1) % POINTS) * 3;
      const dx = line[next] - line[before];
      const dz = line[next + 2] - line[before + 2];
      const length = Math.hypot(dx, dz);
      for (const side of [-1, 1]) {
        position.push(line[at], line[at + 1], line[at + 2]);
        along.push(dx / length, 0, dz / length);
        mark.push(k / POINTS, side, i);
      }
      if (k < POINTS) quad(base + k * 2);
    }
    const start = position.length / 3;
    const nx = -along[base * 3 + 2];
    const nz = along[base * 3];
    for (const end of [-START_LINE, START_LINE]) {
      for (const side of [-1, 1]) {
        position.push(line[0] + nx * end, line[1], line[2] + nz * end);
        along.push(nx, 0, nz);
        mark.push(0, side, i);
      }
    }
    quad(start);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('along', new Float32BufferAttribute(along, 3));
  geometry.setAttribute('mark', new Float32BufferAttribute(mark, 3));
  return geometry.setIndex(index);
}

/** Writes at `out[i]` the point at a fraction of the lap. */
export function pointAt(line: Float32Array, fraction: number, out: Float32Array, i: number) {
  const at = (fraction % 1) * POINTS;
  const k = Math.floor(at);
  const a = k * 3;
  const b = ((k + 1) % POINTS) * 3;
  for (let axis = 0; axis < 3; axis++) out[i + axis] = line[a + axis] + (line[b + axis] - line[a + axis]) * (at - k);
}

/** Circuit that passes closest to a point of the water, or -1 when none is within `reach`. */
export function nearestCircuit(circuits: Float32Array[], x: number, z: number, reach: number): number {
  let nearest = -1;
  let least = reach;
  circuits.forEach((line, i) => {
    for (let k = 0; k < line.length; k += 9) {
      const d = Math.hypot(line[k] - x, line[k + 2] - z);
      if (d < least) {
        least = d;
        nearest = i;
      }
    }
  });
  return nearest;
}
