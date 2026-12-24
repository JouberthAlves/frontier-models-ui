import { LinearSRGBColorSpace, Scene, WebGLRenderer } from 'three';
import { orbitArena, racingArena } from '../data/archive';
import { firstPictures, globeSrc, lapSrc } from '../data/assets';
import { arenaTracks } from '../data/tracks';
import { hasGpu } from '../lib/gpu';
import { photoAt } from '../lib/lap';
import { clamp01, mod } from '../lib/math';
import { prefersReducedMotion, whenIdle } from '../lib/motion';
import type { Place } from '../state/store';
import { createBackdrop } from './backdrop';
import { createCamera } from './camera';
import { createHand } from './hand';
import { createInput } from './input';
import { createJourney } from './journey';
import { createLamp, LAMP, lightUniforms } from './lamp';
import { createLoop } from './loop';
import { createMaterials } from './materials';
import { PHOTOS } from './measures';
import { createModel } from './model';
import { grainTexture } from './noise';
import { createPaper } from './paper';
import { createPick } from './pick';
import { createPictures } from './pictures';
import { PLACES } from './places';
import type { Kit, StudioPlace } from './places/place';
import { createPlates } from './plates';
import { createPose, frontWedge, rest } from './pose';
import { createFrame } from './frame';
import { createReport } from './report';
import { createRig } from './rig';
import { sweepGeometry } from './shapes';
import { createSheets } from './sheets';
import { mixShots } from './shots';
import { createSprings } from './springs';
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
const CRANK_STEP = Math.PI / 4;
/** ms that the pictures of the place have the connection for themselves. */
const PATIENCE = 4000;

function createRenderer(canvas: HTMLCanvasElement): WebGLRenderer | null {
  if (!hasGpu()) return null;
  try {
    const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' });
    // The shaders write what the screen shows. Said this way, the same programs also draw into a texture.
    renderer.outputColorSpace = LinearSRGBColorSpace;
    return renderer;
  } catch {
    return null;
  }
}

/** The model on its table. It knows how to draw, travel and be touched; what each place is, only `places/` knows. */
export function createStudio({ canvas, view: firstView, layout: firstLayout, onEvent, onFrame }: StudioOptions): Studio {
  let renderer = createRenderer(canvas);
  let view = { ...firstView };
  let layout = firstLayout;
  let quality = 1;
  let ready = false;
  let disposed = false;
  let entry: EntryPose | null = null;
  let nod = 0;

  const still = () => !renderer || prefersReducedMotion();
  const springs = createSprings();
  const pose = createPose();
  const grain = grainTexture(renderer ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 1);
  const light = lightUniforms(grain);
  const materials = createMaterials(light);
  const plates = createPlates(light);
  const model = createModel(materials, light);
  const camera = createCamera();
  const lamp = createLamp(springs);
  const rig = createRig(springs, still);
  const pick = createPick(camera, light, pose);
  const pictures = createPictures(() => renderer);
  const backdrop = renderer && createBackdrop(renderer);
  /** Pictures on their way up, from 0 to 1. */
  const fading = new Set<{ value: number }>();

  const scene = new Scene();
  const front = new Scene();
  const table = materials.mesh(sweepGeometry(), materials.table());
  // Last: most of it is behind the model, and its shader is the dearest.
  table.renderOrder = 1;
  table.frustumCulled = false;
  scene.add(model.root, table);

  /* ---------- places ---------- */
  const show = (appear: { value: number }) => {
    if (!ready) appear.value = 1;
    else {
      fading.add(appear);
      wake();
    }
  };
  const sheets = createSheets(model, pictures, show);
  const kit: Kit = {
    get view() {
      return view;
    },
    get layout() {
      return layout;
    },
    pose, camera, lamp, rig, model, materials, light, pictures, sheets, show,
    spring: springs.make,
    paper: () => createPaper(materials, plates),
    amount: place => journey.amount(place),
    shot: (place, page = layout) => of(place).shot(page, view),
    reduced: still,
    wake: () => wake(),
    emit: onEvent
  };
  const places = new Map<Place, StudioPlace>();
  const of = (name: Place): StudioPlace => {
    const place = places.get(name);
    if (!place) throw new Error(`No place called ${name}`);
    return place;
  };
  for (const [name, make] of PLACES) {
    const place = make(kit);
    places.set(name, place);
    if (place.root) scene.add(place.root);
    if (place.front) front.add(place.front);
  }
  const current = () => of(view.place);
  const names = [...places.keys()];
  const journey = createJourney(name => of(name).on, names, view.place);
  const frame = createFrame(names);
  const report = createReport(camera, lamp, model, frame);
  /** Places that were in the last frame: each one hears once that it is gone. */
  const written = new Set<Place>();

  /* ---------- frames ---------- */
  /** Shaders of each set that are built. A journey waits for them instead of freezing on its first frame. */
  const built = { plain: false, full: false };
  const waiting = () => renderer !== null && ready && !built.full && !current().plain;

  function draw(dt: number): boolean {
    const wait = waiting();
    const trip = wait ? 0 : dt;
    if (still()) {
      springs.settle();
      journey.arrive();
    }
    // Under the keyboard the model rests: a handle in focus says aloud where its piece is.
    const watched = document.activeElement?.getAttribute('role') === 'slider';
    let moving = rig.step(dt, Boolean(current().idles) && !entry && !watched);
    moving = springs.step(dt) || moving;
    moving = (journey.step(trip) && !wait) || moving;
    for (const uniform of fading) {
      uniform.value = clamp01(uniform.value + dt / FADE);
      if (uniform.value === 1) fading.delete(uniform);
      moving = true;
    }
    rest(pose);
    rig.write(pose);
    const seen = names.filter(name => journey.amount(name) > 0);
    for (const name of seen) {
      const place = of(name);
      moving = place.step?.(dt, journey.amount(name)) || moving;
      place.pose?.(pose, journey.amount(name));
    }

    const to = current().shot(layout, view);
    const above = entry && entry.descent < 1 && current().entry?.(layout);
    moving = (camera.step(trip, to, above && entry ? mixShots(above, to, entry.descent) : null) && !wait) || moving;
    lamp.setRise(entry ? entry.sun : 1);
    light.uModel.value = entry ? entry.model : 1;
    const reach = model.pose(pose);
    model.focus.value.set(camera.distance, BLUR);
    model.grips.crank.value = rig.grip.crank.x;
    model.grips.drawer.value = rig.grip.drawer.x;
    lamp.write(light, reach);
    light.uText.value = 1 - journey.amount('home');
    let blur = 0;
    places.forEach((place, name) => {
      const amount = journey.amount(name);
      if (place.root) place.root.visible = amount > 0;
      if (place.front) place.front.visible = amount > 0;
      if (!amount) return;
      place.arrange?.(amount);
      blur = Math.max(blur, place.blur?.(amount) ?? 0);
    });
    scene.updateMatrixWorld();
    front.updateMatrixWorld();
    plates.write();
    if (renderer && backdrop && ready) {
      materials.dress(seen.every(name => of(name).plain) ? 'plain' : 'full');
      backdrop.render(scene, front.children.some(({ visible }) => visible) ? front : null, camera.lens, clamp01(blur));
    }

    report.write(pose);
    frame.stop = mod(Math.round(rig.lap.target), PHOTOS);
    for (const name of names) {
      const amount = journey.amount(name);
      frame.there[name] = amount;
      if (amount || written.has(name)) of(name).write?.(frame, amount);
      if (amount) written.add(name);
      else written.delete(name);
    }
    onFrame(frame);
    // The entry is moved from outside: between two of its steps nothing here has come to rest.
    return moving || entry !== null;
  }

  function resize(share = quality) {
    quality = share;
    camera.resize(layout.width, layout.height);
    renderer?.setPixelRatio(density() * quality);
    renderer?.setSize(layout.width, layout.height, false);
    backdrop?.resize(layout.width, layout.height);
  }

  const loop = createLoop({ frame: draw, resize, smallest: COARSE / density(), next: () => (current().idles && !entry && renderer ? rig.untilIdle() : Infinity), rest: rig.rest });
  const { wake } = loop;
  const touch = () => {
    rig.touch();
    wake();
  };

  /* ---------- the hand ---------- */
  function point(target: Target | null) {
    rig.point(target);
    current().point?.(target);
  }
  function click(target: Target) {
    if (target.kind !== 'crank') return current().click?.(target);
    rig.crankSpeed('sent');
    rig.turnCrank(CRANK_STEP);
  }
  const usual = createHand({ camera, lamp, light, rig, pick, pose, opened: () => onEvent({ type: 'go', place: 'prompts' }) });
  const input = createInput({
    canvas,
    at: (x, y) => pick.at(x, y, current().pick),
    grab: (target, x, y) => current().grab?.(target, x, y) ?? usual(target, x, y),
    point,
    click,
    released: ({ piece }) => current().released?.(piece),
    open: () => ready && (!entry || entry.descent >= 1),
    touch,
    emit(event) {
      if (event.type === 'drag') window.clearTimeout(nod);
      onEvent(event);
      wake();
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

  /* ---------- pictures and shaders ---------- */
  const once = <Key>(work: (key: Key) => Promise<void>) => {
    const done = new Map<Key, Promise<void>>();
    return (key: Key) => {
      const known = done.get(key) ?? work(key).then(() => wake());
      done.set(key, known);
      return known;
    };
  };
  /** The shaders of the pieces that only one place has. */
  const compile = once(async (name: Place) => {
    const { root, front } = of(name);
    for (const group of [root, front]) if (group && renderer && !disposed) await renderer.compileAsync(group, camera.lens, scene);
  });
  /** Everything a place needs, from the moment somebody points at the way there. */
  const prepare = (name: Place) => Promise.all([of(name).prepare?.(), compile(name)]);
  const build = once(async (set: keyof typeof built) => {
    if (!renderer || disposed) return;
    await renderer.compileAsync(materials.rack(set), camera.lens, scene);
    if (set === 'full') await backdrop?.compile(camera.lens);
    built[set] = true;
  });
  /** One thing at a time, once the entry is over and whenever the browser has nothing better to do. */
  async function prepareRest() {
    const idle = async () => {
      while (entry && !disposed) await new Promise(resolve => window.setTimeout(resolve, 250));
      await new Promise<void>(resolve => whenIdle(resolve));
    };
    for (const set of ['full', 'plain'] as const) {
      await idle();
      await build(set);
    }
    for (const name of names) {
      await idle();
      if (disposed || !renderer) return;
      await compile(name);
    }
  }

  async function load(): Promise<void> {
    if (!renderer) return;
    const first = firstPictures(view);
    const all: [src: string, bring: () => Promise<void>][] = [
      [
        globeSrc,
        () =>
          pictures.load(globeSrc, texture => {
            model.paper.uPaper.value = texture;
            show(model.paper.uAppear);
          })
      ],
      ...racingArena.map((run, i): [string, () => Promise<void>] => [lapSrc(run.id), () => sheets.load(i)])
    ];
    const bring = (now: boolean) => Promise.all(all.filter(([src]) => first.includes(src) === now).map(([, start]) => start()));
    const seen = Promise.all([bring(true), of(view.place).prepare?.()]);
    // The shaders are built while the page still shows the entry, and the pictures are on their way.
    await Promise.all([build(current().plain ? 'plain' : 'full'), compile(view.place)]);
    if (disposed) return;
    ready = true;
    loop.now();
    wake();
    void prepareRest();
    // What else is in the picture comes up by itself, after the pictures that the place is made of.
    void Promise.race([seen, new Promise(resolve => window.setTimeout(resolve, PATIENCE))]).then(() => bring(false));
    await seen;
  }

  function lose(event: Event) {
    event.preventDefault();
    renderer = null;
    onEvent({ type: 'live', on: false });
    wake();
  }
  canvas.addEventListener('webglcontextlost', lose);

  resize(1);
  for (const name of names) if (journey.amount(name)) of(name).update?.(view, null);
  springs.settle();
  queueMicrotask(() => !disposed && onEvent({ type: 'live', on: renderer !== null }));
  wake();

  return {
    get live() {
      return renderer !== null;
    },
    get ready() {
      return ready;
    },
    update(next, nextLayout) {
      const before = view;
      const resized = nextLayout.width !== layout.width || nextLayout.height !== layout.height;
      view = { ...next };
      layout = nextLayout;
      if (resized) resize();
      if (view.place !== before.place) {
        const stayed = new Set(names.filter(name => journey.amount(name) > 0));
        journey.go(view.place);
        camera.go(!still());
        rig.point(null);
        input.forget();
        rig.touch();
        of(before.place).leave?.();
        void build('full');
        void prepare(view.place);
        for (let name: Place | undefined = view.place; name; name = of(name).on) of(name).update?.(view, stayed.has(name) ? before : null);
      } else {
        for (let name: Place | undefined = view.place; name; name = of(name).on) of(name).update?.(view, before);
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
      current().hint?.(section);
      if (section) void prepare(section);
      wake();
    },
    point(target) {
      point(target);
      touch();
    },
    turnGlobe(steps) {
      // At the start the globe turns freely, and the chosen author may be out of sight.
      const author = mod(frontWedge(rig.globe.target) + steps, orbitArena.length);
      rig.face(author);
      onEvent({ type: 'author', author });
      touch();
    },
    turnRings(photos) {
      rig.turnLap(photos);
      touch();
    },
    turnToZone(zone) {
      const middle = (zone + 0.5) * (PHOTOS / 4);
      rig.turnLap(mod(middle - rig.lap.target + PHOTOS / 2, PHOTOS) - PHOTOS / 2);
      touch();
    },
    turnCrank(steps) {
      rig.crankSpeed('sent');
      rig.turnCrank(steps * CRANK_STEP);
      touch();
    },
    moveLight(around, height) {
      window.clearTimeout(nod);
      lamp.around.speed = lamp.height.speed = 7;
      lamp.aim(lamp.around.target + around, lamp.height.target + height);
      touch();
    },
    resetLight() {
      window.clearTimeout(nod);
      lamp.around.speed = lamp.height.speed = 5;
      lamp.aim(LAMP.around, LAMP.height);
      touch();
    },
    turnPlanet(turn, tilt) {
      current().turnPlanet?.(turn, tilt);
      touch();
    },
    resetPlanet() {
      current().resetPlanet?.();
      touch();
    },
    slide(part) {
      current().slide?.(part);
      touch();
    },
    follow(fraction) {
      // The sound stopped: the lap goes on to the nearest photo and rests there.
      if (fraction === null) {
        rig.turnLap(0);
        return touch();
      }
      const at = photoAt(arenaTracks[view.game].u, fraction);
      rig.lap.target += mod(at - rig.lap.target + PHOTOS / 2, PHOTOS) - PHOTOS / 2;
      touch();
    },
    dispose() {
      disposed = true;
      window.clearTimeout(nod);
      canvas.removeEventListener('webglcontextlost', lose);
      input.dispose();
      loop.dispose();
      places.forEach(place => place.dispose?.());
      pictures.dispose();
      model.dispose();
      table.geometry.dispose();
      materials.dispose();
      plates.dispose();
      backdrop?.dispose();
      grain.dispose();
      renderer?.dispose();
    }
  };
}
