import { Mesh, Scene, WebGLRenderer, type IUniform, type Texture } from 'three';
import { orbitArena, racingArena } from '../data/archive';
import { globeSrc, lapSrc } from '../data/assets';
import { arenaTracks } from '../data/tracks';
import { hasGpu } from '../lib/gpu';
import { photoAt } from '../lib/lap';
import { clamp01, mod, settle, stepSpring } from '../lib/math';
import { prefersReducedMotion } from '../lib/motion';
import { createCamera } from './camera';
import { createInput } from './input';
import { createLamp, LAMP, lightUniforms } from './lamp';
import { createLoop } from './loop';
import { createMaterials } from './materials';
import { PHOTOS } from './measures';
import { createModel, frontWedge } from './model';
import { grainTexture } from './noise';
import { createPick } from './pick';
import { createPictures } from './pictures';
import { mixShots, shotFromAbove, shotOf } from './places';
import { createReport } from './report';
import { createRig } from './rig';
import { sweepGeometry } from './shapes';
import type { EntryPose, Studio, StudioOptions, Target } from './types';

/** Seconds a late picture takes to come up. */
const FADE = 0.4;
/** How much a photo blurs per unit behind the globe: the lens is focused from there to the front. */
const BLUR = 0.16;
/** px of the picture per px of a common screen: thin black pieces on a bright table show their steps at 1. The loop
 *  takes it back where the GPU cannot keep up. */
const FINE = 1.5;
/** The least of them: under this the thin seams of the rings break into dots. */
const COARSE = 0.85;
const density = () => Math.min(Math.max(window.devicePixelRatio || 1, FINE), 2);
/** Degrees and ms of the greeting of the sun, after the entry. */
const NOD = { by: 11, ms: 1000 };

function createRenderer(canvas: HTMLCanvasElement): WebGLRenderer | null {
  if (!hasGpu()) return null;
  try {
    return new WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
}

export function createStudio({ canvas, view: firstView, layout: firstLayout, onEvent, onFrame }: StudioOptions): Studio {
  let renderer = createRenderer(canvas);
  let view = { ...firstView };
  let layout = firstLayout;
  let quality = 1;
  let ready = false;
  let disposed = false;
  let entry: EntryPose | null = null;
  let nod = 0;

  const grain = grainTexture(renderer ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 1);
  const light = lightUniforms(grain);
  const materials = createMaterials(light);
  const paper: IUniform<Texture | null> = { value: null };
  const model = createModel(materials, light, paper);
  const camera = createCamera();
  const lamp = createLamp();
  const rig = createRig(prefersReducedMotion);
  const report = createReport(camera, lamp, model);
  const pick = createPick(camera, light, rig.pose);
  const pictures = renderer && createPictures(renderer);
  /** Pictures on their way up, from 0 to 1. */
  const fading = new Set<IUniform<number>>();

  const scene = new Scene();
  const table = new Mesh(sweepGeometry(), materials.table());
  // Last: most of it is behind the model, and its shader is the dearest.
  table.renderOrder = 1;
  table.frustumCulled = false;
  scene.add(model.root, table);

  /* ---------- frames ---------- */
  function draw(dt: number): boolean {
    const still = !renderer || prefersReducedMotion();
    if (still) {
      rig.settle();
      settle(lamp.around);
      settle(lamp.height);
    }
    let moving = rig.step(dt, view.place === 'home' && !entry);
    for (const s of [lamp.around, lamp.height]) if (s.x !== s.target || s.v) moving = stepSpring(s, dt) || moving;
    for (const uniform of fading) {
      uniform.value = clamp01(uniform.value + dt / FADE);
      if (uniform.value === 1) fading.delete(uniform);
      moving = true;
    }
    const held = entry && entry.descent < 1 ? mixShots(shotFromAbove(layout), shotOf('home', layout), entry.descent) : null;
    moving = camera.step(dt, rig.raise.x, held) || moving;
    lamp.setRise(entry ? entry.sun : 1);
    light.uModel.value = entry ? entry.model : 1;
    model.pose(rig.pose);
    model.focus.value.set(camera.distance, BLUR);
    model.grips.crank.value = rig.grip.crank.x;
    model.grips.drawer.value = rig.grip.drawer.x;
    lamp.write(light);
    scene.updateMatrixWorld();
    if (renderer && ready) renderer.render(scene, camera.lens);
    onFrame(report.write(rig.pose, view.game));
    return moving;
  }

  function resize(share = quality) {
    quality = share;
    camera.resize(layout.width, layout.height);
    renderer?.setPixelRatio(density() * quality);
    renderer?.setSize(layout.width, layout.height, false);
  }

  const loop = createLoop({ frame: draw, resize, smallest: COARSE / density(), next: () => (view.place === 'home' && !entry && renderer ? rig.untilIdle() : Infinity), rest: rig.rest });
  const { wake } = loop;

  /* ---------- the hand ---------- */
  const crankStep = Math.PI / 4;
  function click(target: Target) {
    const { place } = view;
    if (target.kind === 'crank') {
      rig.crankSpeed('sent');
      rig.turnCrank(crankStep);
    } else if (target.kind === 'wedge') {
      if (place === 'orbitarium') return onEvent({ type: 'open-author', author: target.index });
      onEvent({ type: 'author', author: target.index });
      onEvent({ type: 'go', place: 'orbitarium' });
    } else if (target.kind === 'ring') {
      if (place === 'racing') return onEvent({ type: 'open-game', game: target.index });
      onEvent({ type: 'elect', game: target.index });
      onEvent({ type: 'go', place: 'racing' });
    } else if (target.kind === 'drawer') onEvent({ type: 'go', place: 'prompts' });
  }
  /** In the Orbitarium the globe stops with a wedge in front, and that is the author. */
  const inFront = () => frontWedge({ ...rig.pose, globe: rig.globe.target });
  function electFront() {
    const author = inFront();
    rig.face(author);
    onEvent({ type: 'author', author });
  }
  const input = createInput({
    canvas,
    camera,
    lamp,
    rig,
    pick,
    axis: light.uRingAxis.value,
    open: () => ready && (!entry || entry.descent >= 1),
    wake,
    click,
    released: piece => {
      if (view.place === 'orbitarium' && piece === 'globe') electFront();
    },
    emit(event) {
      if (event.type === 'drag') window.clearTimeout(nod);
      onEvent(event);
    }
  });

  /** The sun walks a little and comes back: it shows that the light can be moved. */
  function greet() {
    lamp.around.speed = lamp.height.speed = 3.4;
    lamp.aim(LAMP.around + NOD.by, LAMP.height);
    nod = window.setTimeout(() => {
      lamp.aim(LAMP.around, LAMP.height);
      wake();
    }, NOD.ms);
    wake();
  }

  /* ---------- pictures ---------- */
  const show = (appear: IUniform<number>) => {
    if (!ready) appear.value = 1;
    else {
      fading.add(appear);
      wake();
    }
  };
  async function load(): Promise<void> {
    if (!renderer || !pictures) return;
    await Promise.all([
      pictures.load(globeSrc, texture => {
        paper.value = texture;
        show(model.appear);
      }),
      ...racingArena.map((run, i) =>
        pictures.load(lapSrc(run.id), texture => {
          const { uniforms } = model.rings[i];
          uniforms.uSheet.value = texture;
          show(uniforms.uAppear);
        })
      )
    ]);
    if (disposed || !renderer) return;
    // The shaders are built while the page still shows the entry.
    await renderer.compileAsync(scene, camera.lens);
    if (disposed) return;
    ready = true;
    loop.now();
    wake();
  }

  function lose(event: Event) {
    event.preventDefault();
    renderer = null;
    onEvent({ type: 'live', on: false });
    wake();
  }
  canvas.addEventListener('webglcontextlost', lose);

  resize(1);
  camera.go(shotOf(view.place, layout), false);
  rig.visit(view);
  rig.settle();
  queueMicrotask(() => !disposed && onEvent({ type: 'live', on: renderer !== null }));
  wake();

  return {
    get live() {
      return renderer !== null;
    },
    update(next, nextLayout) {
      const { place, author } = view;
      const resized = nextLayout.width !== layout.width || nextLayout.height !== layout.height;
      view = { ...next };
      layout = nextLayout;
      if (resized) resize();
      const shot = shotOf(view.place, layout);
      if (view.place !== place) {
        camera.go(shot, !prefersReducedMotion() && renderer !== null);
        rig.visit(view);
      } else {
        camera.settle(shot);
        if (view.author !== author && (place === 'orbitarium' || place === 'author')) rig.face(view.author);
      }
      if (resized && ready) loop.now();
      wake();
    },
    load,
    enter(pose) {
      const done = !pose && entry !== null && entry.sun >= 1;
      entry = pose && { ...pose };
      rig.touch();
      if (done && !prefersReducedMotion()) greet();
      wake();
    },
    hint(section) {
      if (view.place === 'home') rig.hint(section);
      wake();
    },
    point(target) {
      rig.touch();
      rig.point(target);
      wake();
    },
    turnGlobe(steps) {
      // At the start the globe turns freely, and the chosen author may be out of sight.
      const author = mod((view.place === 'home' ? inFront() : view.author) + steps, orbitArena.length);
      rig.touch();
      rig.face(author);
      onEvent({ type: 'author', author });
      wake();
    },
    turnRings(photos) {
      rig.touch();
      rig.turnLap(photos);
      wake();
    },
    turnToZone(zone) {
      const middle = (zone + 0.5) * (PHOTOS / 4);
      rig.touch();
      rig.turnLap(mod(middle - rig.lap.target + PHOTOS / 2, PHOTOS) - PHOTOS / 2);
      wake();
    },
    turnCrank(steps) {
      rig.touch();
      rig.crankSpeed('sent');
      rig.turnCrank(steps * crankStep);
      wake();
    },
    moveLight(around, height) {
      window.clearTimeout(nod);
      rig.touch();
      lamp.around.speed = lamp.height.speed = 7;
      lamp.aim(lamp.around.target + around, lamp.height.target + height);
      wake();
    },
    resetLight() {
      window.clearTimeout(nod);
      rig.touch();
      lamp.around.speed = lamp.height.speed = 5;
      lamp.aim(LAMP.around, LAMP.height);
      wake();
    },
    // The open planet and the sound of a lap come with their places.
    turnPlanet() {},
    resetPlanet() {},
    follow(fraction) {
      if (fraction === null) return;
      rig.touch();
      const at = photoAt(arenaTracks[view.game].u, fraction);
      rig.lap.target += mod(at - rig.lap.target + PHOTOS / 2, PHOTOS) - PHOTOS / 2;
      wake();
    },
    dispose() {
      disposed = true;
      window.clearTimeout(nod);
      canvas.removeEventListener('webglcontextlost', lose);
      input.dispose();
      loop.dispose();
      pictures?.dispose();
      model.dispose();
      table.geometry.dispose();
      materials.dispose();
      grain.dispose();
      renderer?.dispose();
    }
  };
}
