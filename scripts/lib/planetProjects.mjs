/* global window, app, seen */
// How to reach a planet inside each solar system: a line changed in the build on its way to the browser, a camera, and the
// draw call that paints the ground. The functions named here run in the page of the project.
import * as skins from './planetSkins.mjs';

const patch = (text, from, to) => {
  if (!text.includes(from)) throw new Error(`the build has changed, not found: ${from}`);
  return text.replace(from, to);
};
/** Maps of the other bodies are loaded tiny: the software card has no room for all of them. */
const OURS = /(earth|moon|mars|jupiter|saturn|valles|mola|clouds|night|ring)/;

const opus = {
  tone: 'opus',
  edit(path, { text, shrunk }) {
    if (path.includes('/index-') && path.endsWith('.js')) {
      const reached = patch(text(), 'y.start(),await document.fonts.ready', 'window.app=y,y.start(),await document.fonts.ready');
      return patch(reached, 'u.compile(v).then(()=>u.prepare(v))', 'Promise.resolve()');
    }
    if (/\/tex\/earth_night/.test(path)) return shrunk(4096, 2048);
    if (/\/tex\/.*webp$/.test(path) && !OURS.test(path)) return shrunk(16, 8);
    return null;
  },
  ready: () => window.app,
  prepare() {
    app.opening.end(true);
    app.clock.paused = true;
  },
  async visit(name) {
    app.visit(app.world.byId(name));
    // The flight is only numbers: nothing has to be drawn on the way.
    const { render } = app.renderer;
    app.renderer.render = () => {};
    await seen.step(400, 90);
    app.renderer.render = render;
    seen.draws.clear();
    await seen.step(1);
  },
  async noon(name) {
    const at = body => app.scale.drawn.get(app.world.byId(body)).x;
    const far = Math.hypot(...app.cam.offset);
    app.cam.offset = seen.unit(seen.sub(at('sun'), at(name))).map(v => v * far);
    await seen.step(2);
  },
  where(name) {
    const body = app.world.byId(name);
    const { x, R } = app.scale.drawn.get(body);
    const axes = [[0, 1, 0], [0, 0, 1], [1, 0, 0]].map(axis => seen.turn(body.q, axis));
    const pose = seen.pose(axes, [app.cam.right, app.cam.upv, app.cam.fwd.map(v => -v)]);
    return { pose, distance: Math.hypot(...seen.sub(app.cam.position(), x)) / R, flat: body.polar };
  },
  exposure: () => 1,
  ground: () => [{ draw: { mark: 'fn bodyPoint(', at: 0 }, skin: skins.opus }],
  rings: () => ({ draw: { mark: 'fn calmAt(' }, skin: skins.opusRings }),
  ringSize() {
    const { ring, radius } = app.world.byId('saturn');
    return [ring.inner / radius, ring.outer / radius];
  }
};

const sonnet = {
  path: '/?debug',
  tone: 'sonnet',
  edit: (path, { shrunk }) => (/\/tex\/.*jpg$/.test(path) && !OURS.test(path) ? shrunk(16, 8) : null),
  ready: () => window.orbitarium,
  async prepare() {
    window.app = window.orbitarium;
    const { render } = app.renderer;
    app.renderer.render = () => {};
    app.opening?.skip();
    for (let i = 0; i < 40 && app.opening; i += 1) await seen.step(10, 40);
    app.renderer.render = render;
    app.clock.paused = true;
  },
  async visit(name) {
    app.select(app.world.get(name));
    const { render } = app.renderer;
    app.renderer.render = () => {};
    await seen.step(400, 40);
    app.renderer.render = render;
    seen.draws.clear();
    await seen.step(1);
  },
  async noon(name) {
    const body = app.world.get(name);
    const [x, y, z] = seen.unit(seen.sub(app.world.sun.pos, body.pos));
    app.rig.place(body, Math.atan2(y, x), Math.asin(z), app.rig.dist);
    await seen.step(2);
  },
  where(name) {
    const body = app.world.get(name);
    const forward = seen.unit(app.rig.forward);
    const right = seen.unit(seen.cross(forward, app.rig.up));
    const axes = [[0, 1, 0], [0, 0, 1], [1, 0, 0]].map(axis => seen.turn(body.orientation, axis));
    const pose = seen.pose(axes, [right, seen.cross(right, forward), forward.map(v => -v)]);
    return { pose, distance: Math.hypot(...seen.sub(app.rig.pos, body.dpos)) / body.drawn, flat: 1 - (body.def.appearance.flattening ?? 0) };
  },
  exposure: () => app.renderer.exposure,
  /** Every body has its own numbers: only the draws made with them count. */
  about(name) {
    const body = app.world.get(name);
    seen.only = app.renderer.bodyGpu.get(body).bind;
    return { air: Boolean(body.def.appearance.atmosphere) };
  },
  ground: (name, { air }) => [
    { draw: { mark: 'fn surfaceUV(', by: 'vs/fs' }, skin: skins.sonnet },
    ...(air ? [{ draw: { mark: 'fn chapman(', by: 'vs/fs' }, skin: skins.sonnetAir, over: true }] : [])
  ],
  rings: () => ({ draw: { mark: 'fn ringNoise(', by: 'vs/fs' }, skin: skins.sonnetRings }),
  ringSize: () => [66900 / 58232, 141000 / 58232]
};

/** Place of each body in the project's own list. */
const ASTRA = { earth: 3, moon: 10, mars: 4, jupiter: 5, saturn: 6 };
const astraMax = {
  tone: 'astraMax',
  edit(path, { text, shrunk }) {
    if (path.endsWith('/main.js')) {
      const reached = patch(text(), 'const g = game || new Game()', `const g = window.app = game || new Game(); g.places = ${JSON.stringify(ASTRA)}`);
      // The insides of the planets, for its sandbox: minutes of work that no surface needs.
      return patch(reached, '[24, 20, 14, 10, 8].entries()', '[8].entries()');
    }
    const map = path.match(/assets\/(\d+)\.jpg$/)?.[1];
    return map && ![3, 4, 5, 6, 9, 11, 12, 13].includes(Number(map)) ? shrunk(16, 8) : null;
  },
  ready: () => window.app?.renderer?.finish && app.lost === false,
  async prepare() {
    app.skip();
    app.paused = true;
    await seen.step(3);
  },
  async visit(name) {
    const body = app.bodies[app.places[name]];
    app.select(body.key);
    app.cam.fly(body, app.bodies, true);
    const { draw } = app.renderer;
    app.renderer.draw = () => {};
    // Coming from the whole system the camera would stay far: bodies are drawn larger there and hold it back.
    for (let i = 0; i < 6; i += 1) {
      app.cam.goal = app.cam.span = body.r * (body.ring ? 4.98 : 3.29);
      await seen.step(1);
    }
    app.renderer.exposure = 1.07;
    app.renderer.draw = draw;
    seen.draws.clear();
    await seen.step(3);
  },
  async noon(name) {
    const body = app.bodies[app.places[name]];
    const [x, y, z] = seen.unit(seen.sub(app.bodies[0].p, body.p));
    app.cam.goto(body.key, body.p, app.cam.span, Math.atan2(y, x), Math.asin(z), 0);
    await seen.step(3);
  },
  where(name) {
    const { axis, phase, pos, draw } = app.bodies[app.places[name]];
    const { eye, right, up, fwd } = app.cam;
    const east = seen.around(seen.unit(seen.cross([0, 1, 0], axis)), axis, phase);
    const pose = seen.pose([east, axis, seen.cross(east, axis)], [right, up, fwd.map(v => -v)]);
    return { pose, distance: Math.hypot(...seen.sub(eye, pos)) / draw, flat: 1 };
  },
  exposure: () => app.renderer.exposure,
  ground: name => [{ draw: { mark: 'fn surf(', by: 'globe/surface' }, instance: ASTRA[name], skin: skins.astraMax }],
  rings: () => ({ draw: { mark: 'fn ringColor(', by: 'ringVertex/rings' }, instance: ASTRA.saturn, skin: skins.astraMaxRings }),
  ringSize: () => app.bodies[app.places.saturn].ring.slice(0, 2)
};

const astraPersistent = {
  tone: 'astraPersistent',
  edit(path, { text }) {
    if (!path.endsWith('/orbitarium.js')) return null;
    const loops = /\b(\w+)\.last=performance\.now\(\),requestAnimationFrame\(\1\.frame\)/;
    const alone = patch(text(), 'this.last=performance.now(),requestAnimationFrame(this.frame)', '0');
    return patch(alone, 'of[4,6,8,11,15].entries()', 'of[4].entries()').replace(loops, 'window.app=$1,$&');
  },
  // An element of the page has the id "app" too.
  ready: () => window.app?.cam?.frames,
  async prepare() {
    app.cam.skip();
    app.paused = true;
    await seen.step(2);
  },
  async visit(name) {
    app.fly(app.world.bodies.find(({ key }) => key === name));
    const { draw } = app.renderer;
    app.renderer.draw = () => {};
    await seen.step(120, 50);
    app.renderer.draw = draw;
    seen.draws.clear();
    await seen.step(1);
  },
  async noon(name) {
    const at = body => app.world.bodies.find(({ key }) => key === body).p;
    app.cam.dir = seen.unit(seen.sub(at('sun'), at(name)));
    await seen.step(2);
  },
  where(name) {
    const { body, c, r } = app.cam.frames.find(frame => frame.body.key === name);
    const { right, up, forward } = app.cam;
    const { axis, angle, phase } = body;
    const prime = seen.around(seen.unit(seen.cross(axis, Math.abs(axis[2]) < 0.95 ? [0, 0, 1] : [0, 1, 0])), axis, angle + (phase || 0));
    const pose = seen.pose([seen.cross(axis, prime), axis, prime], [right, up, forward.map(v => -v)]);
    return { pose, distance: Math.hypot(...c) / r, flat: { jupiter: 1 / 1.065, saturn: 1 / 1.096 }[name] ?? 1 };
  },
  exposure: () => app.renderer.exposure,
  about: name => ({ index: app.cam.frames.find(frame => frame.body.key === name).index }),
  ground: (name, { index }) => [{ draw: { mark: 'fn material(', by: 'disk/globe', index }, skin: skins.astraPersistent }],
  rings: ({ index }) => ({ draw: { mark: 'fn ringMap(', by: 'ringCard/ringBand', index }, skin: skins.astraPersistentRings }),
  ringSize() {
    const { inner, outer } = app.world.bodies.find(({ key }) => key === 'saturn').rings[0];
    return [inner, outer];
  }
};

export const projects = {
  'opus-5.6-source': opus,
  'sonnet-5.6-source': sonnet,
  'gpt-6.3-astra-max-v3-source': astraMax,
  'gpt-6.3-astra-persistent-v3-source': astraPersistent
};
