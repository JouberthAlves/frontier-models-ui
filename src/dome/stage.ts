import { Color, Group, Mesh, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer, type Material } from 'three';
import type { Core } from './core';
import { Caster, focalOf, homeCamera } from './framing';
import { createGlow } from './glow';
import { createHalo } from './halo';
import { DOME_RADIUS, FOV, RIM, TAN_HALF_FOV } from './geometry';
import { clamp01, easeInOut, mix } from './math';
import { createMaquette } from './maquette';
import { createPictures } from './pictures';
import { createPlanet } from './planet';
import { createPlates } from './plates';
import { createRoom, type Light } from './room';
import { createRows } from './rows';
import { createWater } from './water';

/** How much lower the projection sits in the water: its image comes closer to the edge. */
const SINK = 0.45;
/** Strength of the halo around everything that gives light. */
const GLOW = 0.62;

/** The 3D room: draws what the core says. It keeps no choices of its own. */
export function createStage(canvas: HTMLCanvasElement, wake: () => void) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.05, 60);
  const behind = new Color('#0b1014');
  const nothing = new Color(0);
  scene.background = behind;

  const pictures = createPictures(renderer, wake);
  const caster = new Caster();
  const room = createRoom(scene);
  const maquette = createMaquette(pictures);
  const rows = createRows(pictures, caster);
  const planet = createPlanet(pictures, caster);
  const halo = createHalo(planet.mesh.material.uniforms, caster);
  const plates = createPlates(pictures, caster);
  const projection = new Group();
  projection.add(rows.group, halo.mesh, planet.mesh, plates.group);
  scene.add(maquette.root, projection);

  const water = createWater({
    renderer, scene, camera, wake,
    reflecting(on) {
      // Without the trays the photos of the rings show from below.
      for (const tray of maquette.trays) tray.visible = !on;
      projection.position.y = on ? -SINK : 0;
      plates.reflect(on);
    }
  });
  scene.add(water.group);
  const glow = createGlow(renderer, scene, camera);
  function onlySources(on: boolean) {
    scene.background = on ? nothing : behind;
    room.dome.visible = !on;
    water.source(on, glow.size);
  }

  const light: Light = { day: 0, lamp: 1, floor: 1, project: 1, room: 0 };
  const ray = new Raycaster();
  const pointer = new Vector2();
  const point = new Vector3();
  const globe = { x: 0, y: 0, r: 0, depth: 1 };
  let width = 1;
  let height = 1;

  // Entry: from straight above, with the rings on the seams of the metal plate, to the home framing.
  function placeCamera({ pose, shot, rig }: Core): number {
    if (!pose || pose.drop >= 1) {
      // The eye follows the mouse a few centimetres, aiming at the wall: the maquette slides in front of it.
      camera.position.set(rig.peekX.x, shot.camY + rig.peekY.x, shot.camZ);
      const wall = shot.camZ + DOME_RADIUS;
      camera.rotation.set(shot.pitch - rig.peekY.x / wall, rig.peekX.x / wall, 0);
      return 1;
    }
    const seated = easeInOut(pose.drop);
    const home = homeCamera(width, height);
    const plate = (RIM * height) / 2 / (pose.radius * TAN_HALF_FOV);
    const high = mix(plate, Math.max(11.5, 8.6 / Math.min(1, (width / height) * 0.9)), easeInOut(pose.rise));
    const angle = mix(Math.PI / 2 - 0.0005, home.angle, seated);
    const distance = mix(high, home.distance, seated);
    const y = Math.sin(angle) * distance + 0.02 * seated;
    const z = Math.cos(angle) * distance;
    camera.position.set(0, y, z);
    camera.rotation.set(Math.atan2(home.aim * seated - y, z), 0, 0);
    return seated;
  }

  function placeGlobe() {
    camera.updateMatrixWorld();
    globe.depth = -point.set(0, 0, 0).applyMatrix4(camera.matrixWorldInverse).z;
    point.set(0, 0, 0).project(camera);
    globe.x = ((point.x + 1) / 2) * width;
    globe.y = ((1 - point.y) / 2) * height;
    globe.r = focalOf(height) / globe.depth;
  }

  function aim(x: number, y: number) {
    ray.setFromCamera(pointer.set((x / width) * 2 - 1, 1 - (y / height) * 2), camera);
  }

  return {
    /** Where the globe is on screen. Rewritten by `draw`. */
    globe,
    resize(w: number, h: number, dpr: number) {
      // Never empty: a browser may report 0 while the window opens or turns.
      width = Math.max(1, w);
      height = Math.max(1, h);
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      water.resize(width, height);
      glow.resize(width, height);
    },
    /** Draws a frame and says whether something of the room itself still moves. */
    draw(core: Core, dt: number): boolean {
      const { pose, shot } = core;
      light.day = pose?.day ?? 0;
      light.lamp = pose?.lamp ?? 1;
      light.floor = pose?.floor ?? 1;
      light.project = pose?.project ?? 1;
      light.room = shot.room;

      const seated = placeCamera(core);
      placeGlobe();
      room.light(light, seated);
      maquette.pose(core, seated, clamp01(Math.max(light.lamp, light.day * 0.85)));
      caster.aim(shot, width, height);
      rows.draw(core, light.project);
      // The planet lights up last.
      const late = easeInOut(clamp01(light.project * 2 - 1));
      let moving = planet.draw(core, dt, late, globe);
      halo.draw(core);
      plates.draw(core, renderer.getPixelRatio());
      if (pictures.step(dt)) moving = true;

      if (water.draw(core, light, seated, dt)) moving = true;
      renderer.render(scene, camera);
      glow.draw(GLOW * (1 - light.room), onlySources);
      return moving;
    },
    /** Compiles the shaders without blocking, and shows what already arrived. */
    async warmUp() {
      pictures.settle();
      await water.compile();
      await glow.compile();
      await renderer.compileAsync(scene, camera);
    },
    pick(x: number, y: number, slack: number) {
      aim(x, y);
      return maquette.pick(ray, camera, height, slack);
    },
    touchWater(x: number, y: number, click: boolean) {
      aim(x, y);
      return water.touch(ray.ray, click);
    },
    dispose() {
      rows.dispose();
      pictures.dispose();
      water.dispose();
      glow.dispose();
      scene.remove(water.group);
      scene.traverse(object => {
        if (!(object instanceof Mesh)) return;
        object.geometry.dispose();
        [object.material].flat().forEach((material: Material) => material.dispose());
      });
      renderer.dispose();
    }
  };
}
export type Stage = ReturnType<typeof createStage>;
