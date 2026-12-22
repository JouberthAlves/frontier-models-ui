import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CircleGeometry, CylinderGeometry, DoubleSide, DynamicDrawUsage, Group, LatheGeometry, MathUtils, Mesh,
  Plane, Points, ShaderMaterial, Vector2, Vector3, Vector4, type PerspectiveCamera, type Ray, type Scene, type ShaderMaterialParameters, type WebGLRenderer
} from 'three';
import { arenaTracks } from '../data/tracks';
import { layCircuits, mapFor, nearestCircuit, pointAt, threadGeometry, type CircuitMap } from './circuits';
import type { Core } from './core';
import { CURB_Y, DOME_RADIUS, FLOOR_Y, GAMES, WATER_RADIUS, WATER_Y } from './geometry';
import { fractionAt } from './lap';
import { createMirror } from './mirror';
import { createNoise } from './noise';
import type { Light } from './room';
import {
  BASIN, BEAD_FRAGMENT, BEAD_VERTEX, RIPPLE_LIFE, RIPPLES, SURFACE_VERTEX, THREAD_FRAGMENT, THREAD_VERTEX, WALL_GLOW, WASH, WATER
} from './waterShaders';

/** A ripple of the pointer comes at most this often, in seconds and in distance. */
const RIPPLE_EVERY = 0.22;
const RIPPLE_APART = 0.3;
/** How far from a circuit the pointer still lights it. */
const REACH = 1.2;
/** ms a circuit stays lit after the mouse passed, or after a click. */
const LIT_BY_PASSING = 2500;
const LIT_BY_CLICK = 6000;
/** Under this the camera looks straight down and the water reflects almost nothing. */
const FROM_ABOVE = 0.05;

const smooth = (t: number) => t * t * (3 - 2 * t);

interface WaterOptions {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  /** Changes in the room that only the reflection sees. Called around its pass. */
  reflecting: (on: boolean) => void;
  wake: () => void;
}

/** The floor: a dark mirror of water around the maquette, with the real circuits floating on it as
 *  threads of light. The bead of each circuit is where the ring of its game is on the lap. */
export function createWater({ renderer, scene, camera, reflecting, wake }: WaterOptions) {
  const mirror = createMirror(renderer, scene, camera);
  const noise = createNoise();
  const ripples = Array.from({ length: RIPPLES }, () => new Vector4(0, 0, -99, 0));
  const focus = new Float32Array(GAMES);
  const laps = new Float32Array(GAMES);
  const uniforms = {
    uLight: { value: 0 }, uDay: { value: 0 }, uLamp: { value: 0 }, uProject: { value: 0 }, uRoom: { value: 0 },
    uTime: { value: 0 }, uSeated: { value: 0 }, uReach: { value: 0 }, uHead: { value: 0 },
    uNoise: { value: noise }, uReflection: { value: mirror.texture }, uMirror: { value: mirror.matrix }, uRipples: { value: ripples },
    uScreen: { value: new Vector2(1, 1) }, uThin: { value: 1 }, uSource: { value: 0 }, uStrip: { value: 1 }, uFocus: { value: focus }, uAnyFocus: { value: 0 }, uLaps: { value: laps }
  };
  const material = (vertexShader: string, fragmentShader: string, more?: ShaderMaterialParameters) => new ShaderMaterial({ uniforms, vertexShader, fragmentShader, ...more });

  const profile = [
    [DOME_RADIUS, CURB_Y], [WATER_RADIUS + 0.05, CURB_Y], [WATER_RADIUS + 0.025, CURB_Y - 0.004], [WATER_RADIUS + 0.004, CURB_Y - 0.025], [WATER_RADIUS, CURB_Y - 0.05],
    [WATER_RADIUS, FLOOR_Y + 0.02], [WATER_RADIUS - 0.02, FLOOR_Y], [2, FLOOR_Y], [0, FLOOR_Y]
  ].map(([x, y]) => new Vector2(x, y));
  const basin = new Mesh(new LatheGeometry(profile, 120), material(SURFACE_VERTEX, BASIN));
  const water = new Mesh(new CircleGeometry(WATER_RADIUS + 0.01, 120), material(SURFACE_VERTEX, WATER, { transparent: true, premultipliedAlpha: true, depthWrite: false }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = WATER_Y;
  const glow = new Mesh(
    new CylinderGeometry(DOME_RADIUS - 0.18, DOME_RADIUS - 0.18, WASH, 96, 1, true),
    material(SURFACE_VERTEX, WALL_GLOW, { side: BackSide, transparent: true, blending: AdditiveBlending, depthWrite: false })
  );
  glow.position.y = CURB_Y + WASH / 2;

  const threads = new Mesh(new BufferGeometry(), material(THREAD_VERTEX, THREAD_FRAGMENT, { transparent: true, premultipliedAlpha: true, depthWrite: false, side: DoubleSide }));
  const beadAt = new BufferAttribute(new Float32Array(GAMES * 3), 3).setUsage(DynamicDrawUsage);
  const beadGeometry = new BufferGeometry();
  beadGeometry.setAttribute('position', beadAt);
  beadGeometry.setAttribute('circuit', new BufferAttribute(Float32Array.from({ length: GAMES }, (_, i) => i), 1));
  const beads = new Points(beadGeometry, material(BEAD_VERTEX, BEAD_FRAGMENT, { transparent: true, depthWrite: false }));
  beads.frustumCulled = false;
  threads.renderOrder = 1;
  beads.renderOrder = 2;

  const lines = new Group();
  lines.add(threads, beads);
  const surface = new Group();
  surface.add(water, lines);
  const group = new Group();
  group.add(basin, surface, glow);

  /* ---------- circuits ---------- */
  let map: CircuitMap | null = null;
  let circuits: Float32Array[] = [];
  function lay(next: CircuitMap) {
    if (next === map) return;
    map = next;
    circuits = layCircuits(map);
    threads.geometry.dispose();
    threads.geometry = threadGeometry(circuits);
    beadGeometry.setDrawRange(0, circuits.length);
  }

  // The circuit under the mouse stays lit. After it, or after a tap, the light lasts a little more.
  let pointed = -1;
  let kept = -1;
  let dim = 0;
  function keepLit(circuit: number, ms: number) {
    kept = circuit;
    window.clearTimeout(dim);
    if (circuit < 0) return;
    dim = window.setTimeout(() => {
      kept = -1;
      wake();
    }, ms);
  }

  /** Follows the lit circuit and says whether some light is still changing. */
  function stepFocus(dt: number, calm: boolean): boolean {
    const lit = pointed < 0 ? kept : pointed;
    let moving = false;
    let most = 0;
    for (let i = 0; i < GAMES; i++) {
      const left = (i === lit ? 1 : 0) - focus[i];
      if (calm || Math.abs(left) < 0.002) focus[i] += left;
      else {
        focus[i] += left * (1 - Math.exp(-dt * 6));
        moving = true;
      }
      most = Math.max(most, focus[i]);
    }
    uniforms.uAnyFocus.value = most;
    return moving;
  }

  /** A bead goes with its ring. When the light comes on it runs one whole lap, pulling the light, and stops where it was. */
  function placeBeads({ rig }: Core) {
    const head = (uniforms.uHead.value = smooth(uniforms.uLight.value));
    circuits.forEach((line, i) => {
      laps[i] = fractionAt(arenaTracks[i].u, rig.trail[i]);
      pointAt(line, laps[i] + head, beadAt.array as Float32Array, i * 3);
    });
    beadAt.needsUpdate = true;
  }

  /* ---------- ripples ---------- */
  const ground = new Plane(new Vector3(0, 1, 0), -WATER_Y);
  const point = new Vector3();
  const last = { x: 99, z: 99, time: -99 };
  let turn = 0;
  let still = false;
  const screen = new Vector2(1, 1);
  let thin = 1;
  function ripple(x: number, z: number, click: boolean) {
    const time = uniforms.uTime.value;
    if (still || (!click && (time - last.time < RIPPLE_EVERY || Math.hypot(x - last.x, z - last.z) < RIPPLE_APART))) return;
    Object.assign(last, { x, z, time });
    ripples[turn++ % RIPPLES].set(x, z, time, click ? 0.06 : 0.03);
  }

  /** The strip of light goes out where the photos are projected over it: it would sparkle between them. */
  const foot = new Vector3();
  function stripShown({ shot, layout }: Core): number {
    foot.set(0, CURB_Y, -DOME_RADIUS).project(camera);
    const y = ((1 - foot.y) / 2) * layout.height;
    const covered = Math.min((shot.bottom - y) / 24, (y - shot.top) / 24 + 1);
    return 1 - Math.min(1, Math.max(0, covered));
  }

  /** The lowest ray of the camera reaches the far edge of the floor. */
  const direction = new Vector3();
  function inView(): boolean {
    const lowest = Math.asin(camera.getWorldDirection(direction).y) - (camera.fov / 2) * MathUtils.DEG2RAD;
    return lowest < Math.atan2(CURB_Y - camera.position.y, camera.position.z + DOME_RADIUS);
  }

  return {
    group,
    /** Call after everything else is in place, right before the room is drawn. Says whether the water still moves by itself. */
    draw(core: Core, light: Light, seated: number, dt: number): boolean {
      still = core.calm;
      pointed = core.hover?.kind === 'circuit' ? core.hover.index : -1;
      uniforms.uLight.value = light.floor;
      uniforms.uDay.value = light.day;
      uniforms.uLamp.value = light.lamp;
      uniforms.uProject.value = light.project;
      uniforms.uRoom.value = light.room;
      uniforms.uSeated.value = seated;
      uniforms.uStrip.value = seated < 1 ? 1 : stripShown(core);
      uniforms.uReach.value = 1.2 + 10.4 * (1 - (1 - light.floor) ** 1.35);
      if (!still) uniforms.uTime.value += dt;

      const fading = stepFocus(dt, still);
      group.visible = inView();
      if (!group.visible) return false;
      lines.visible = light.room < 0.99;
      placeBeads(core);
      if (seated >= FROM_ABOVE) {
        surface.visible = false;
        reflecting(true);
        mirror.render();
        reflecting(false);
        surface.visible = true;
      }
      return fading || (!still && (core.stirred || uniforms.uTime.value - last.time < RIPPLE_LIFE));
    },
    /** The pointer over the water: makes a ripple and lights the closest circuit. Returns it, and whether it
     *  was already lit; null when there is none, or when the house lights are on. */
    touch(ray: Ray, click: boolean): { circuit: number; lit: boolean } | null {
      if (!group.visible || !ray.intersectPlane(ground, point) || Math.hypot(point.x, point.z) > WATER_RADIUS) return null;
      ripple(point.x, point.z, click);
      const circuit = uniforms.uRoom.value > 0.5 ? -1 : nearestCircuit(circuits, point.x, point.z, REACH);
      const lit = circuit === pointed || circuit === kept;
      keepLit(circuit, click ? LIT_BY_CLICK : LIT_BY_PASSING);
      return circuit < 0 ? null : { circuit, lit };
    },
    resize(width: number, height: number) {
      const dpr = renderer.getPixelRatio();
      mirror.resize(width, height);
      lay(mapFor(width, height));
      uniforms.uScreen.value.copy(screen.set((width * dpr) / 2, (height * dpr) / 2));
      uniforms.uThin.value = thin = 0.8 * dpr;
    },
    /** Only what gives light stays, drawn thick enough for a small picture of `size` px. */
    source(on: boolean, size: Vector2) {
      basin.visible = water.visible = !on;
      uniforms.uSource.value = on ? 1 : 0;
      if (on) uniforms.uScreen.value.copy(size).multiplyScalar(0.5);
      else uniforms.uScreen.value.copy(screen);
      // As thick, for its picture, on a phone as on a wide screen.
      uniforms.uThin.value = on ? Math.max(size.x, size.y) * 0.0019 : thin;
    },
    compile: mirror.compile,
    dispose() {
      window.clearTimeout(dim);
      mirror.dispose();
      noise.dispose();
      for (const part of [basin, water, glow, threads, beads]) {
        part.geometry.dispose();
        part.material.dispose();
      }
    }
  };
}
