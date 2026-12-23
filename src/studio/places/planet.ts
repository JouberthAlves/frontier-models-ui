import { Group, Matrix3, Matrix4, Mesh, Quaternion, Vector2, Vector3, type Texture } from 'three';
import { orbitArena } from '../../data/archive';
import { inkOf as inkFor, poseOf } from '../../data/poses';
import type { Body } from '../../state/store';
import { mix, RAD, smooth } from '../../lib/math';
import { PLACE } from '../glsl/light';
import { PLANET } from '../glsl/planet';
import { COATS } from '../materials';
import { CUP } from '../measures';
import { globeGeometry, ribsGeometry } from '../shapes';
import { axesOf } from '../shots';
import type { LargeMap } from './largeMaps';
import type { Kit } from './place';

/** How the camera of an open planet looks at it: the poses were measured from there. */
export const VIEW = { az: -0.2, el: 0.14 };
/** Furthest the rings may lean from lying flat: past it they would cut the grip of the crank, wherever it stands. */
const LEAN = 48 * RAD;
/** Enough for a rib to disappear under the paper. */
const SUNK = 0.016;
const UP = new Vector3(0, 1, 0);

/** One planet as it is printed: whose, and which way it stands. With two authors both have the pose of the first one,
 *  so that a coast that ends at the rib goes on behind it. */
export interface Print {
  body: Body;
  left: number;
  right: number | null;
  maps: [Texture | null, Texture | null];
}

const inkOf = (author: number, body: Body) => inkFor(orbitArena[author].id, body);

const { right, up, back } = axesOf(VIEW.az, VIEW.el);
const fromView = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, back));
const [toSide, toTop] = [new Quaternion(), new Quaternion()];
const [north, axis] = [new Vector3(), new Vector3()];
const restOf = ({ left, body }: Print): number[] => poseOf(orbitArena[left].id, body)?.pose ?? [1, 0, 0, 0, 1, 0, 0, 0, 1];

/** Which way a print stands, turned and tilted by the hand. */
export function standing(print: Print, turn: number, tilt: number, out: Quaternion): Quaternion {
  const [a, b, c, d, e, f, g, h, i] = restOf(print);
  out.setFromRotationMatrix(new Matrix4().set(a, b, c, 0, d, e, f, 0, g, h, i, 0, 0, 0, 0, 1));
  out.premultiply(toSide.setFromAxisAngle(UP, turn)).premultiply(toTop.setFromAxisAngle(axis.set(1, 0, 0), tilt)).premultiply(fromView);
  if (print.body !== 'saturn') return out;
  const lean = north.copy(UP).applyQuaternion(out).angleTo(UP);
  // The rings slide along the limit instead of going through the base.
  if (lean > LEAN) out.premultiply(toTop.setFromAxisAngle(axis.crossVectors(north, UP).normalize(), lean - LEAN));
  return out;
}

const flatOf = (author: number, body: Body) => poseOf(orbitArena[author].id, body)?.flat ?? 1;

/** The shape of a print: a ball pressed along its own axis. `divide`: 1 when two authors have half each. */
export function shapeOf(print: Print, turn: Quaternion, divide: number, out: Matrix3): Matrix3 {
  const own = flatOf(print.left, print.body);
  const flat = print.right === null ? own : mix(own, (own + flatOf(print.right, print.body)) / 2, divide);
  const { x, y, z } = north.copy(UP).applyQuaternion(turn);
  const k = flat - 1;
  return out.set(1 + k * x * x, k * x * y, k * x * z, k * x * y, 1 + k * y * y, k * y * z, k * x * z, k * y * z, 1 + k * z * z);
}
export function mixShapes(a: Matrix3, b: Matrix3, t: number, out: Matrix3): Matrix3 {
  for (let i = 0; i < 9; i++) out.elements[i] = mix(a.elements[i], b.elements[i], t);
  return out;
}

const round = new Matrix3();
/** How much lower or higher than a perfect ball it rests on the ring of the column: it touches where it is widest. */
export function seat(shape: Matrix3): number {
  // Points of the surface: p with p·M·p = 1.
  const inverse = round.copy(shape).invert();
  const m = inverse.multiply(inverse).elements;
  let highest = -Infinity;
  for (let i = 0; i < 24; i++) {
    const [x, z] = [CUP.radius * Math.sin((i / 24) * Math.PI * 2), CUP.radius * Math.cos((i / 24) * Math.PI * 2)];
    const [a, b, c] = [m[4], 2 * (m[1] * x + m[5] * z), m[0] * x * x + 2 * m[2] * x * z + m[8] * z * z - 1];
    const low = (-b - Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a);
    highest = Math.max(highest, CUP.y - low);
  }
  return highest;
}

/** The globe once it is one planet: its paper, and the two ribs that go over it. */
export function createPlanet(kit: Kit) {
  const { light, materials } = kit;
  const root = new Group();
  const uniforms = {
    uWas: { value: null as Texture | null },
    uWasOther: { value: null as Texture | null },
    uNow: { value: null as Texture | null },
    uNowOther: { value: null as Texture | null },
    uNowLarge: { value: null as Texture | null },
    uNowOtherLarge: { value: null as Texture | null },
    uLarge: { value: new Vector2() },
    uWasTurn: { value: new Matrix3() },
    uNowTurn: { value: new Matrix3() },
    uWasInk: { value: new Vector2(1, 1) },
    uWasOtherInk: { value: new Vector2(1, 1) },
    uNowInk: { value: new Vector2(1, 1) },
    uNowOtherInk: { value: new Vector2(1, 1) },
    uSweep: { value: 10 },
    uDivide: { value: 10 }
  };
  const geometries = [globeGeometry(), ribsGeometry([0]), ribsGeometry([0, Math.PI])];
  const paint = materials.paint(COATS.rib);
  const ball = new Mesh(geometries[0], materials.surface({ vertex: PLACE, fragment: PLANET, uniforms }));
  /** One that goes from edge to edge, and one that stands between two authors: this one is seen at its ends too. */
  const [moving, still] = [materials.mesh(geometries[1], paint), materials.mesh(geometries[2], paint)];
  for (const mesh of [ball, moving, still]) {
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
  }

  const shape = new Matrix4();
  const spin = new Matrix4();
  const basis = new Matrix4();
  const [side, top, front, size] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

  /** `large`: the same maps at twice the size, for each side, as far as they are there. */
  function print(which: 'Was' | 'Now', { maps, body, left, right }: Print, turn: Quaternion, large: (LargeMap | null)[]) {
    // Once it is all there, or something else is coming over it, the large one is the map.
    const whole = large.map(map => (map && (which === 'Was' || map.shown.value === 1) ? map.texture : null));
    uniforms[`u${which}`].value = whole[0] ?? maps[0];
    uniforms[`u${which}Other`].value = whole[1] ?? maps[1] ?? maps[0];
    if (which === 'Now') {
      const [mine, other] = large.map((map, i) => (map?.texture && !whole[i] ? map.shown.value : 0));
      uniforms.uLarge.value.set(mine, other);
      uniforms.uNowLarge.value = mine ? (large[0]?.texture ?? null) : null;
      uniforms.uNowOtherLarge.value = other ? (large[1]?.texture ?? null) : null;
    }
    uniforms[`u${which}Ink`].value.set(...inkOf(left, body));
    uniforms[`u${which}OtherInk`].value.set(...inkOf(right ?? left, body));
    uniforms[`u${which}Turn`].value.setFromMatrix4(spin.makeRotationFromQuaternion(turn)).transpose();
  }

  return {
    root,
    /** To the right of the picture, as seen from the middle of the globe. */
    side,
    print,
    /** Nothing is being wiped: a map that was let go would be sent to the GPU again just for being named. */
    forget() {
      uniforms.uWas.value = uniforms.uWasOther.value = null;
    },
    /** Puts everything in place for this camera. `swept` and `divide`: angles of the two ribs, or null. */
    write(form: Matrix3, middle: Vector3, uncovered: boolean, swept: number | null, divide: number | null) {
      const eye = kit.camera.lens.position;
      front.subVectors(eye, middle).normalize();
      top.copy(kit.camera.up).addScaledVector(front, -kit.camera.up.dot(front)).normalize();
      side.crossVectors(top, front);
      light.uPeelView.value.set(side.x, top.x, front.x, side.y, top.y, front.y, side.z, top.z, front.z);
      light.uBallIn.value.copy(form).invert();

      const m = form.elements;
      shape.set(m[0], m[3], m[6], middle.x, m[1], m[4], m[7], middle.y, m[2], m[5], m[8], middle.z, 0, 0, 0, 1);
      ball.matrix.copy(shape);
      ball.visible = uncovered;
      uniforms.uSweep.value = swept !== null && light.uPeel.value > 9 ? swept : 10;
      uniforms.uDivide.value = divide ?? 10;
      basis.makeBasis(side, top, front);
      const rib = (mesh: Mesh, angle: number | null) => {
        mesh.visible = angle !== null;
        if (angle === null) return;
        // Near the edge of the picture it sinks into the paper: its ends are at the poles, always in sight.
        spin.makeRotationY(angle).scale(size.setScalar(1 - SUNK * smooth((Math.abs(angle) - 1.2) / 0.4)));
        mesh.matrix.copy(shape).multiply(basis).multiply(spin);
      };
      rib(moving, swept);
      rib(still, divide);
    },
    /** The form of the globe and where it stands, for the wedges that are still on it. */
    shape,
    dispose() {
      geometries.forEach(geometry => geometry.dispose());
    }
  };
}
