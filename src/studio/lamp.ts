import { Color, Matrix3, Vector2, Vector3, Vector4, type IUniform, type Texture } from 'three';
import { clamp, clamp01, mix, RAD } from '../lib/math';
import { fanOf } from './fan';
import { RODS } from './glsl/light';
import { axisOf, CUP, FLOOR, LEAN, RING, RINGS } from './measures';
import { LIMITS } from './places/spots';
import type { Springs } from './springs';

/** Where the lamp stands at the start, measured on the shadows of the mockup: degrees around the table (0 in
 *  front, negative to the left) and over it, and its distance in radii of the globe. */
export const LAMP = { around: -40, height: 45, distance: 6.4, size: 0.08 };
/** How far to the left the shadow of the globe may go, in units of the model: past it lies the menu. From the right
 *  the lamp has to stay higher for that. */
const LEFTMOST = 1.9;
/** Degrees from the front of the model to the camera of the start. */
const EYE = -17;
/** How far to the side of the lamp the window that the varnish reflects is, and how high. Never right behind the model, where
 *  every flat piece would shine white, nor in front of it: it would lie over the photos and the face of the globe. So it
 *  follows the lamp to the right less and less, and goes no further than `nearest`. */
const WINDOW = { aside: -84, height: 25, farthest: -140, nearest: -104 };

// Light, not paint: linear values.
const SUN = new Color().setRGB(1.07, 1, 0.92);
/** What the lamp and the room add to the open table at the start. Their sum is #e9a535 after the film. The room alone
 *  is the darkest a shadow gets behind the text: ink on it still reads at 4.5 to 1. */
const TABLE_SUN = new Color().setRGB(0.422, 0.2135, 0.03);
const TABLE_ROOM = new Color().setRGB(0.476, 0.1745, 0.007);
/** #b0751c: the table before the lamp comes on, the same colour as the page under the entry. */
const TABLE_SHADE = new Color().setRGB(0.434, 0.178, 0.0116);
const FILL = new Color().setRGB(0.032, 0.032, 0.035);
const WINDOW_LIGHT = new Color().setRGB(11.4, 11.9, 12.8);
/** The photos of the rings as one colour, lit. */
const TOPS = new Color().setRGB(0.15, 0.125, 0.1);

const direction = (around: number, height: number, out: Vector3) =>
  out.set(Math.sin(around * RAD) * Math.cos(height * RAD), Math.sin(height * RAD), Math.cos(around * RAD) * Math.cos(height * RAD));

/** The lamp and the middle of the window at the start. What is printed is always exposed as by these: moving the light
 *  changes shadows and gloss, never whether a photo can be seen. */
export const START = {
  lamp: direction(LAMP.around, LAMP.height, new Vector3()).multiplyScalar(LAMP.distance),
  window: direction(LAMP.around + WINDOW.aside, WINDOW.height, new Vector3())
};

function windowAt(around: number): number {
  const past = around - LAMP.around;
  if (past <= 0) return Math.max(around + WINDOW.aside, WINDOW.farthest);
  const start = LAMP.around + WINDOW.aside;
  const room = WINDOW.nearest - start;
  return start + room * (1 - Math.exp(-past / room));
}

/** Where the visitor looks at the globe from, in every place. */
const VIEWER = direction(-14, 11, new Vector3());
/** The light that comes back from the table to the dark side of the globe, once the lamp leaves its place and most of what
 *  the visitor sees would be that side: how much, and how soon. */
const BACK = { most: 0.2, soon: 3 };

/** Uniforms that every material shares, one object: written once a frame. */
export function lightUniforms(grain: Texture) {
  const u = <T>(value: T): IUniform<T> => ({ value });
  const flat = SUN.clone().multiplyScalar(Math.sin(LAMP.height * RAD));
  return {
    uLamp: u(new Vector3()),
    uLampSize: u(LAMP.size),
    uSun: u(SUN.clone()),
    uDay: u(1),
    uModel: u(1),
    uRingAxis: u(axisOf(LEAN)),
    uRingCentre: u(new Vector3()),
    uAxis: u(axisOf(LEAN)),
    uRodA: u(Array.from({ length: RODS }, () => new Vector4())),
    uRodB: u(Array.from({ length: RODS }, () => new Vector4())),
    uDrawer: u(0),
    uRingShade: u(new Vector4()),
    uTableSun: u(new Color()),
    uTableRoom: u(new Color()),
    uFill: u(FILL.clone()),
    uWindow: u(new Matrix3()),
    uWindowLight: u(new Color()),
    uGrain: u(grain),
    uTint: u(new Color(TABLE_SUN.r / flat.r, TABLE_SUN.g / flat.g, TABLE_SUN.b / flat.b)),
    uCanopy: u({ x: 0, y: 0 }),
    uStain: u({ x: 0, y: 0 }),
    uTops: u(new Color()),
    // How much more of the lamp the photos on the rings get than their slant to it says.
    uExposed: u(1),
    // On the globe alone: the way that light comes from, and how much of it.
    uCard: u(new Vector4()),
    // From here on, only the full set of shaders asks.
    uText: u(0),
    uBall: u(new Vector3()),
    uLap: u(0),
    uRing: u(Array.from({ length: RINGS }, () => new Vector4())),
    uRow: u(Array.from({ length: RINGS }, () => new Vector2(0, -1))),
    uLifts: u(Array.from({ length: RINGS }, () => new Vector4())),
    uFan: u(Array.from({ length: RINGS }, () => new Vector4(...fanOf(1)))),
    uRingTurn: u(0),
    uArc: u(new Vector2(-Math.PI, Math.PI)),
    uWhole: u(0),
    uApart: u(0),
    uReach: u(9),
    uBand: u(1),
    uHover: u(1),
    uBallIn: u(new Matrix3()),
    uPeel: u(-10),
    uPeelView: u(new Matrix3()),
    uPlates: u<Texture | null>(null),
    uPlateGrid: u<Texture | null>(null),
    uPlateBox: u(new Vector4()),
    uPlateCount: u(0),
    uPlateSoft: u(1),
    uCup: u(new Vector3(CUP.y, CUP.radius + CUP.rim, 0)),
    uVeilAt: u(new Vector4(0, 0, 0, 0)),
    uVeilAxis: u(new Vector3(0, 1, 0)),
    uVeilCut: u(new Vector4(0, 0, 0, 1)),
    uVeilSize: u(new Vector4(1.2, 2.2, 1.2, 2.2)),
    uVeil: u<Texture | null>(null)
  };
}
export type LightUniforms = ReturnType<typeof lightUniforms>;

/** The lamp: two weights that follow the hand, and how much of the day has come. */
export function createLamp(springs: Springs) {
  const around = springs.make(LAMP.around, 9);
  const height = springs.make(LAMP.height, 9);
  const toLight = new Vector3();
  const side = new Vector3();
  const up = new Vector3();
  const pane = new Vector3();
  const centre = new Vector3();
  const aimed = new Vector3();
  let rise = 1;

  const aim = (a: number, h: number) => {
    around.target = clamp(a, ...LIMITS.around);
    const aside = Math.max(0, Math.sin((around.target - EYE) * RAD));
    const lowest = Math.max(LIMITS.height[0], Math.atan((-FLOOR * aside) / LEFTMOST) / RAD);
    height.target = clamp(h, lowest, LIMITS.height[1]);
  };

  const way = () => {
    const low = 1 - (1 - rise) ** 3;
    return direction(around.x - 26 * (1 - low), mix(13, height.x, low), toLight);
  };

  return {
    around,
    height,
    aim,
    /** Unit vector to the lamp, as it is now. */
    way,
    /** The hand carries the end of the shadow of the globe over the floor, by so much from where it was. `running`: the
     *  angle, in degrees, counted on past half a turn, so that the lamp waits at its limit instead of going around. */
    carry(from: { around: number; height: number }, x: number, z: number, running: (angle: number) => number) {
      direction(from.around, from.height, toLight);
      const drop = FLOOR / toLight.y;
      side.set(toLight.x * drop + x, FLOOR, toLight.z * drop + z).negate().normalize();
      aim(running(Math.atan2(side.x, side.z) / RAD), Math.asin(side.y) / RAD);
    },
    /** 0: off. 1: in its place. The shadows are born long and run to where they belong. */
    setRise(t: number) {
      rise = t;
    },
    /** `reach`: radius of the rings. Their middle and their axis are already in the uniforms. */
    write(u: LightUniforms, reach: number) {
      const now = way();
      const day = clamp01(rise * 1.8) ** 1.5;
      u.uLamp.value.copy(now).multiplyScalar(LAMP.distance);
      u.uDay.value = day;
      u.uTableSun.value.copy(u.uTint.value).multiply(SUN).multiplyScalar(now.y * day);
      u.uTableRoom.value.copy(TABLE_SHADE).lerp(TABLE_ROOM, day);
      // With the lamp off the eye gets used to the dark: the model still has to be read.
      u.uFill.value.copy(FILL).multiplyScalar(3 - 2 * day);
      u.uWindowLight.value.copy(WINDOW_LIGHT).multiplyScalar(day);
      u.uTops.value.copy(TOPS).multiplyScalar(0.18 + 0.82 * day);
      // The light that the rings lose as the lamp leaves its place is given back to their photos. In its place this is
      // exactly 1, also while it rises: they wake up with the rest.
      direction(around.x, height.x, aimed).multiplyScalar(LAMP.distance);
      u.uExposed.value = (START.lamp.dot(u.uRingAxis.value) / Math.max(0.6, aimed.dot(u.uRingAxis.value))) ** 0.85;
      const seen = aimed.dot(VIEWER) / LAMP.distance;
      side.copy(VIEWER).multiplyScalar(2 * seen).addScaledVector(aimed, -1 / LAMP.distance);
      u.uCard.value.set(side.x, side.y, side.z, BACK.most * day * clamp01((START.lamp.dot(VIEWER) / LAMP.distance - seen) * BACK.soon));
      direction(windowAt(around.x), WINDOW.height + (height.x - LAMP.height) * 0.4, pane);
      side.set(pane.z, 0, -pane.x).normalize();
      up.crossVectors(pane, side);
      u.uWindow.value.set(side.x, up.x, pane.x, side.y, up.y, pane.y, side.z, up.z, pane.z);
      u.uStain.value.x = (around.x - LAMP.around) * 0.018;
      u.uStain.value.y = (height.x - LAMP.height) * 0.05;

      centre.copy(u.uRingAxis.value).multiplyScalar(RING.y).add(u.uRingCentre.value);
      const past = (FLOOR - u.uLamp.value.y) / (centre.y - u.uLamp.value.y);
      centre.sub(u.uLamp.value).multiplyScalar(past).add(u.uLamp.value);
      u.uRingShade.value.set(centre.x, centre.z, reach * past, 0);
      const lean = Math.min(0.6, 1.3 / Math.hypot(centre.x, centre.z)) * day;
      u.uCanopy.value.x = centre.x * lean;
      u.uCanopy.value.y = centre.z * lean;
    }
  };
}
export type Lamp = ReturnType<typeof createLamp>;
