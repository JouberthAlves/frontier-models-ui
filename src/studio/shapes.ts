import { BoxGeometry, BufferAttribute, BufferGeometry, InstancedBufferGeometry, LatheGeometry, SphereGeometry, Vector2, Vector3 } from 'three';
import { AXIS, BASE, baseRadius, COLUMN, CRANK, CUP, DRAWER, FLOOR, PHOTOS, RIB, ringInner, RING } from './measures';

type Corner = [r: number, y: number, round?: number];

/** Turned piece: a profile from the bottom to the top whose corners are cut round. Every flat part keeps its own
 *  normal, so an edge shines like an edge. */
function turned(corners: Corner[], segments = 96, steps = 4): BufferGeometry {
  const line: { at: Vector2; normal: Vector2 }[] = [];
  const point = (i: number) => new Vector2(corners[i][0], corners[i][1]);
  const outward = (from: Vector2, to: Vector2) => new Vector2(to.y - from.y, from.x - to.x).normalize();
  corners.forEach((corner, i) => {
    const at = point(i);
    const before = i > 0 ? outward(point(i - 1), at) : null;
    const after = i < corners.length - 1 ? outward(at, point(i + 1)) : null;
    const round = corner[2] ?? 0;
    if (!before || !after || !round) {
      if (before) line.push({ at, normal: before });
      if (after) line.push({ at, normal: after });
      return;
    }
    const from = at.clone().add(point(i - 1).sub(at).setLength(round));
    const to = at.clone().add(point(i + 1).sub(at).setLength(round));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const curve = from.clone().multiplyScalar((1 - t) ** 2).addScaledVector(at, 2 * t * (1 - t)).addScaledVector(to, t * t);
      line.push({ at: curve, normal: before.clone().lerp(after, t).normalize() });
    }
  });
  const geometry = new LatheGeometry(line.map(({ at }) => at), segments);
  const normals = geometry.attributes.normal;
  for (let i = 0; i <= segments; i++) {
    const turn = (i / segments) * Math.PI * 2;
    line.forEach(({ normal }, j) => normals.setXYZ(i * line.length + j, normal.x * Math.sin(turn), normal.y, normal.x * Math.cos(turn)));
  }
  return geometry;
}

/** The table: a floor that curves up into the backdrop, with no corner anywhere. `uv` is the way along the paper. The strip
 *  in the middle is what the opening shows; the others are for a camera that has to go far back in a small window: past the
 *  end of the table there would be only black. */
export function sweepGeometry(): BufferGeometry {
  const profile: { y: number; z: number; normal: [number, number]; way: number }[] = [
    { y: FLOOR, z: SWEEP.near, normal: [1, 0], way: -SWEEP.near },
    { y: FLOOR, z: 40, normal: [1, 0], way: -40 },
    { y: FLOOR, z: -SWEEP.from, normal: [1, 0], way: SWEEP.from }
  ];
  const steps = 48;
  for (let i = 1; i <= steps; i++) {
    const a = (i / steps) * (Math.PI / 2);
    profile.push({
      y: FLOOR + SWEEP.radius * (1 - Math.cos(a)),
      z: -SWEEP.from - SWEEP.radius * Math.sin(a),
      normal: [Math.cos(a), Math.sin(a)],
      way: SWEEP.from + SWEEP.radius * a
    });
  }
  const last = profile[profile.length - 1];
  for (const y of [40, SWEEP.high]) profile.push({ ...last, y, way: last.way + y - last.y });
  const sides = [-SWEEP.aside, -60, 60, SWEEP.aside];
  const [positions, normals, uvs, index]: number[][] = [[], [], [], []];
  profile.forEach(({ y, z, normal, way }, i) => {
    sides.forEach((x, k) => {
      positions.push(x, y, z);
      normals.push(0, normal[0], normal[1]);
      uvs.push(x, way);
      if (!i || !k) return;
      const at = i * sides.length + k;
      const before = at - sides.length;
      index.push(before - 1, before, at - 1, at - 1, before, at);
    });
  });
  return geometryOf(positions, normals, index, uvs);
}
const SWEEP = { from: 7, radius: 6, near: 240, aside: 240, high: 160 };

function geometryOf(positions: number[], normals: number[], index: number[], uvs?: number[]) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  if (uvs) geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(index);
  return geometry;
}

export const globeGeometry = () => new SphereGeometry(1, 192, 96);

/** Black strips over cuts of the globe: low arches that follow meridians, from pole to pole. */
export function ribsGeometry(longitudes: number[]): BufferGeometry {
  const [positions, normals, index]: number[][] = [[], [], []];
  const along = 72;
  const across = 8;
  const at = new Vector3();
  const out = new Vector3();
  const side = new Vector3();
  for (const lon of longitudes) {
    side.set(Math.cos(lon), 0, -Math.sin(lon));
    const first = positions.length / 3;
    for (let i = 0; i <= along; i++) {
      const lat = (i / along - 0.5) * Math.PI;
      out.set(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon));
      for (let k = 0; k <= across; k++) {
        const a = (k / across - 0.5) * Math.PI;
        // A flat arch with round shoulders.
        const [x, y] = [Math.sin(a) * RIB.half, Math.sqrt(Math.cos(a)) * RIB.height - 0.002];
        at.copy(out).multiplyScalar(1 + y).addScaledVector(side, x);
        positions.push(at.x, at.y, at.z);
        at.copy(out).multiplyScalar(Math.cos(a) + 0.12).addScaledVector(side, Math.sin(a) * 0.8).normalize();
        normals.push(at.x, at.y, at.z);
        if (!i || !k) continue;
        const [a0, a1] = [first + (i - 1) * (across + 1) + k - 1, first + i * (across + 1) + k - 1];
        index.push(a0, a0 + 1, a1, a1, a0 + 1, a1 + 1);
      }
    }
  }
  return geometryOf(positions, normals, index);
}

/** Collar where the axis goes into the globe. */
export const capGeometry = () =>
  turned([[0.064, 0.98], [0.06, 1.02, 0.01], [0.046, 1.036, 0.008], [0.02, 1.038]], 48, 5);

export const axisGeometry = () => {
  const { half, radius } = AXIS;
  return turned([[0, -half], [radius, -half, 0.012], [radius, half, 0.012], [0, half]], 24);
};

export const plateGeometry = (ring: number) => {
  const inner = ringInner(ring);
  const [low, high, outer] = [RING.y - RING.thickness, RING.y, inner + RING.width];
  // From the inner top edge around the outside and back, all corners chamfered.
  return turned([[inner, low], [outer, low, 0.005], [outer, high, 0.006], [inner, high, 0.006], [inner, low]], 256, 3);
};

/** One photo of a ring: the vertex shader bends it. */
export function printGeometry(): InstancedBufferGeometry {
  const box = new BoxGeometry(1, 1, 1, 8, 1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.index = box.index;
  geometry.setAttribute('position', box.attributes.position);
  geometry.setAttribute('normal', box.attributes.normal);
  geometry.instanceCount = PHOTOS;
  return geometry;
}

export const baseGeometry = () =>
  turned(
    [[0, FLOOR], [1.336, FLOOR], [1.341, FLOOR + 0.012, 0.004], [baseRadius(FLOOR + 0.022), FLOOR + 0.022, 0.004], [BASE.topRadius, BASE.top, 0.022], [0, BASE.top]],
    192,
    6
  );

export const columnGeometry = () =>
  turned(
    [[COLUMN.bottomRadius + 0.012, BASE.top - 0.01], [COLUMN.bottomRadius, BASE.top + 0.016, 0.014], [COLUMN.topRadius, COLUMN.top, 0.016], [0.03, COLUMN.top], [0.026, COLUMN.top - 0.008], [0, COLUMN.top - 0.008]],
    48
  );

/** The stand of a ball: a stem that opens into a shallow dish, with a rim where the globe rests. */
export const cupGeometry = () => {
  const { radius, y, rim } = CUP;
  return turned(
    [
      [0.074, COLUMN.top - 0.06], [0.06, y - 0.3, 0.05], [0.12, y - 0.2, 0.06], [radius - 0.03, y - 0.05, 0.05], [radius + rim, y - 0.03, 0.014],
      [radius + rim, y + 0.012, 0.014], [radius - 0.01, y, 0.012], [radius - 0.08, y - 0.075, 0.04], [0, y - 0.185]
    ],
    128,
    6
  );
};

export const clampGeometry = () => turned([[0.02, -0.09], [0.06, -0.09, 0.012], [0.064, 0.09, 0.012], [0.02, 0.09]], 40);
export const knobGeometry = () => turned([[0.03, 0], [0.034, 0.05, 0.006], [0, 0.05]], 24);
/** A bar of length 1 along y, to be stretched between two points. */
export const barGeometry = (radius: number) => turned([[radius, 0], [radius, 1]], 24);
export const bossGeometry = () => turned([[0.062, -0.075], [0.056, 0.03, 0.016], [0, 0.034]], 32);

/** Red grip: a rounded handle, a little thinner at the foot. */
export const gripGeometry = () => {
  const { grip, gripLow, gripHigh } = CRANK;
  return turned([[0, gripLow], [grip * 0.7, gripLow, 0.025], [grip, gripHigh, grip * 0.98], [0, gripHigh]], 48, 12);
};

/** Front of the drawer, bent like the side of the base, with the slot that serves as a handle. */
export function drawerFrontGeometry(): BufferGeometry {
  const [positions, normals, index]: number[][] = [[], [], []];
  const columns = 28;
  const proud = 0.0015;
  const rows: [y: number, out: number, ny: number][] = [
    [DRAWER.low, -0.03, -1],
    [DRAWER.low, proud, -1],
    [DRAWER.low, proud, 0.36],
    [DRAWER.high, proud, 0.36],
    [DRAWER.high, proud, 1],
    [DRAWER.high, -0.03, 1]
  ];
  rows.forEach(([y, out, ny], row) => {
    for (let i = 0; i <= columns; i++) {
      const turn = (i / columns - 0.5) * 2 * DRAWER.half;
      const r = baseRadius(y) + out;
      const flat = Math.sqrt(Math.max(0, 1 - ny * ny));
      positions.push(r * Math.sin(turn), y, r * Math.cos(turn));
      normals.push(flat * Math.sin(turn), ny, flat * Math.cos(turn));
      if (!row || !i) continue;
      const [a, b] = [(row - 1) * (columns + 1) + i - 1, row * (columns + 1) + i - 1];
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  });
  return geometryOf(positions, normals, index);
}

/** The tray behind the front, open at the top: a floor that follows the curve of the front, and two sides. */
export function trayGeometry(): BufferGeometry {
  const [positions, normals, index]: number[][] = [[], [], []];
  const wall = DRAWER.half * 0.94;
  // All the way out its corners still end inside the base, which is round.
  const back = -0.06;
  const [floor, top] = [DRAWER.low + 0.012, DRAWER.high - 0.02];
  const r = baseRadius(DRAWER.low) - 0.03;
  const columns = 16;
  const quad = (first: number, step: number) => index.push(first, first + 1, first + step, first + step, first + 1, first + step + 1);
  for (let i = 0; i <= columns; i++) {
    const turn = (i / columns - 0.5) * 2 * wall;
    positions.push(r * Math.sin(turn), floor, r * Math.cos(turn), r * Math.sin(turn), floor, back);
    normals.push(0, 1, 0, 0, 1, 0);
    if (i) quad(2 * i - 2, 2);
  }
  for (const side of [-1, 1]) {
    const [x, front] = [side * r * Math.sin(wall), r * Math.cos(wall)];
    const first = positions.length / 3;
    positions.push(x, floor, front, x, top, front, x, floor, back, x, top, back);
    for (let k = 0; k < 4; k++) normals.push(-side, 0, 0);
    quad(first, 2);
  }
  return geometryOf(positions, normals, index);
}
export const sheetGeometry = (): BufferGeometry => new BoxGeometry(0.5, 0.05, 0.78);
