import {
  BufferGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  SphereGeometry, Vector2, Vector3, type PerspectiveCamera, type Raycaster
} from 'three';
import { lapSrc, planetSrc } from '../data/assets';
import { orbitArena, racingArena } from '../data/archive';
import type { Core } from './core';
import { focalOf } from './framing';
import { AUTHORS, AXIS, FOOT_RADIUS, GAMES, PHOTO_STEP, PHOTOS, RIM, RING_GAP, RING_WIDTH, ringInner, TILT_X, TILT_Z, WEDGE } from './geometry';
import { clamp, mod } from './math';
import { litBy, type Pictures } from './pictures';
import type { Target } from './types';

const COLUMNS = 5;
const LINES = PHOTOS / COLUMNS;
const CUT = 0.03; // dark gap between wedges, in radians
const HALF_THICK = 0.014;

/** Shell of a wedge around -x, with the Earth of its author projected flat, as seen from outside. */
function shellGeometry() {
  const geometry = new SphereGeometry(1, 16, 40, -(WEDGE - CUT) / 2, WEDGE - CUT);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, 0.5 + 0.4 * position.getZ(i), 0.5 + 0.4 * position.getY(i));
  return geometry;
}

/** The 40 photos of a lap laid on a ring, photo k centred at angle k, read by whoever stands outside. */
function photosGeometry(ring: number) {
  const inner = ringInner(ring);
  const outer = inner + RING_WIDTH;
  const steps = 4;
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let k = 0; k < PHOTOS; k++) {
    const column = k % COLUMNS;
    const line = Math.floor(k / COLUMNS);
    for (let s = 0; s <= steps; s++) {
      const angle = (k - 0.44 + (0.88 * s) / steps) * PHOTO_STEP;
      const u = (column + 1 - s / steps) / COLUMNS;
      position.push(Math.cos(angle) * inner, 0, Math.sin(angle) * inner, Math.cos(angle) * outer, 0, Math.sin(angle) * outer);
      uv.push(u, 1 - line / LINES - 0.012, u, 1 - (line + 1) / LINES + 0.012);
      if (s < steps) {
        const a = (k * (steps + 1) + s) * 2;
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

function trayGeometry(ring: number) {
  const inner = ringInner(ring) - 0.008;
  const outer = inner + RING_WIDTH + 0.016;
  const profile = [[inner, -HALF_THICK], [outer, -HALF_THICK], [outer, HALF_THICK], [inner, HALF_THICK], [inner, -HALF_THICK]];
  return new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 128);
}

/** What the pointer took of the maquette. */
export interface Grip {
  target: Extract<Target, { kind: 'wedge' | 'ring' }>;
  /** Turn, in radians, that keeps the point that was taken at x px. */
  angleAt: (x: number) => number;
  side: number;
}

/** Close to the edge of a round piece a pixel would turn it too much: past this share of the radius it goes on at the same pace. */
const EDGE = 0.85;
const turnTo = (s: number) => (Math.abs(s) <= EDGE ? Math.asin(s) : Math.sign(s) * (Math.asin(EDGE) + (Math.abs(s) - EDGE) / Math.sqrt(1 - EDGE * EDGE)));
/** Closer to the axis the point goes around too fast to be followed. */
const CLOSEST = 0.5;

/** The museum model that projects: globe in wedges, one per author, and rings, one per game. */
export function createMaquette(pictures: Pictures) {
  const steel = new MeshStandardMaterial({ color: 0x23292f, roughness: 0.6, metalness: 0.35, side: DoubleSide });
  const root = new Group();
  const tilted = new Group();
  const globe = new Group();
  root.add(tilted);
  tilted.add(globe);

  const shell = shellGeometry();
  const cut = new CircleGeometry(1, 40, -Math.PI / 2, Math.PI);
  const wedges = orbitArena.map((author, i) => {
    const pivot = new Group();
    const wedge = new Group();
    const earth = pictures.get(planetSrc(author.id, 'earth'), 'first');
    const material = new MeshStandardMaterial({ map: earth.texture, roughness: 0.7, emissive: 0xffffff, emissiveMap: earth.texture });
    pivot.rotation.y = i * WEDGE;
    wedge.add(new Mesh(shell, material));
    // The two dark faces that show when the wedge leaves the globe.
    for (const side of [-1, 1]) {
      const face = new Mesh(cut, steel);
      face.rotation.y = Math.PI + (side * (WEDGE - CUT)) / 2;
      wedge.add(face);
    }
    pivot.add(wedge);
    globe.add(pivot);
    return { wedge, material, earth };
  });
  globe.add(new Mesh(new SphereGeometry(0.93, 40, 24), new MeshBasicMaterial({ color: 0x0b0e11 })));
  tilted.add(new Mesh(new CylinderGeometry(0.028, 0.028, 2 * AXIS, 14), steel));

  const rings = racingArena.map((game, i) => {
    const ring = new Group();
    const lap = pictures.get(lapSrc(game.id), 'first');
    const material = new MeshBasicMaterial({ map: lap.texture, side: DoubleSide });
    const photos = new Mesh(photosGeometry(i), material);
    photos.position.y = HALF_THICK + 0.004;
    const tray = new Mesh(trayGeometry(i), steel);
    ring.add(tray, photos);
    tilted.add(ring);
    return { ring, tray, material, lap };
  });

  const foot = new Mesh(new CylinderGeometry(FOOT_RADIUS - 0.1, FOOT_RADIUS, 0.24, 60), steel);
  foot.position.y = -1.95;
  const column = new Mesh(new CylinderGeometry(0.07, 0.1, 0.9, 20), steel);
  column.position.y = -1.5;
  root.add(foot, column);

  const origin = new Vector3();
  const direction = new Vector3();
  const point = new Vector3();

  /** Angle of a point that goes around the axis, `y` over the middle, from its place on screen. */
  function around(radius: number, y: number, front: boolean, camera: PerspectiveCamera, height: number): Grip['angleAt'] {
    const { x: middle, z } = point.set(0, y, 0).applyMatrix4(tilted.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    const focal = focalOf(height);
    const half = (height * camera.aspect) / 2;
    return x => {
      const slope = (x - half) / focal;
      const turn = turnTo((-slope * z - middle) / (Math.max(CLOSEST, radius) * Math.hypot(1, slope)));
      return (front ? turn : Math.PI - turn) - Math.atan(slope);
    };
  }

  return {
    root,
    trays: rings.map(({ tray }) => tray),

    /** `seated`: 0 lies flat under the metal plate of the entry, 1 tilts to the visitor. `light`: 0 to 1. */
    pose({ rig }: Core, seated: number, light: number) {
      tilted.rotation.x = TILT_X * seated;
      tilted.rotation.z = TILT_Z * seated + rig.sway.x;
      // From above, the cuts of the globe lie on the seams of the plate.
      globe.rotation.y = Math.PI / 2 - rig.globe.x * WEDGE + ((1 - seated) * WEDGE) / 2;
      wedges.forEach(({ wedge, material, earth }, i) => {
        wedge.position.x = -0.16 * rig.wedgeLift[i].x;
        material.map = material.emissiveMap = earth.texture;
        material.color.setScalar(earth.shown);
        material.emissiveIntensity = litBy(light, 0.03, 0.35, earth);
      });
      rings.forEach(({ ring, material, lap }, i) => {
        ring.rotation.y = (rig.trail[i] - PHOTOS / 4) * PHOTO_STEP;
        ring.position.y = rig.ringLift[i].x * 0.085;
        material.map = lap.texture;
        material.color.setRGB(0.91, 0.86, 0.78).multiplyScalar(litBy(light, 0.09, 1, lap));
      });
    },

    /** Wedge or ring under the ray, or nothing. `slack`: 1 for a finger, 0 for the mouse. */
    pick(ray: Raycaster, camera: PerspectiveCamera, height: number, slack: number): Grip | null {
      origin.copy(ray.ray.origin);
      direction.copy(ray.ray.origin).add(ray.ray.direction);
      tilted.worldToLocal(origin);
      tilted.worldToLocal(direction).sub(origin).normalize();
      let grip: Grip | null = null;
      let near = Infinity;
      const b = origin.dot(direction);
      const disc = b * b - origin.lengthSq() + (1.02 + slack * 0.1) ** 2;
      if (disc > 0) {
        near = -b - Math.sqrt(disc);
        point.copy(direction).multiplyScalar(near).add(origin);
        const angle = Math.atan2(point.z, -point.x) - globe.rotation.y;
        grip = { target: { kind: 'wedge', index: mod(Math.round(angle / WEDGE), AUTHORS) }, angleAt: around(Math.hypot(point.x, point.z), point.y, true, camera, height), side: 0 };
      }
      const flat = -origin.y / direction.y;
      if (flat > 0 && flat < near) {
        point.copy(direction).multiplyScalar(flat).add(origin);
        const radius = Math.hypot(point.x, point.z);
        if (radius > ringInner(0) - 0.02 - slack * 0.1 && radius < RIM + 0.04 + slack * 0.3) {
          const index = clamp(Math.floor((radius - ringInner(0)) / (RING_WIDTH + RING_GAP)), 0, GAMES - 1);
          const side = point.x / RIM;
          grip = { target: { kind: 'ring', index }, angleAt: around(radius, 0, point.z >= 0, camera, height), side };
        }
      }
      return grip;
    }
  };
}
