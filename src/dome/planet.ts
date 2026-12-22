import { BufferAttribute, type Texture } from 'three';
import { orbitArena } from '../data/archive';
import { planetSrc, REST } from '../data/assets';
import { poseOf } from '../data/poses';
import { BODIES, type Body } from '../state/store';
import type { Core } from './core';
import type { Caster } from './framing';
import { AUTHORS } from './geometry';
import { clamp, mod } from './math';
import { aimGlobe, createGlobe, fetchModel, filesOf, gripOf, isLost, isReady, type Model } from './model';
import type { Picture, Pictures } from './pictures';
import { PLANET } from './planetShader';
import { authorInFront } from './rig';
import { createSheet, gridIndex, ORDER, PASS_AT, projectionMaterial } from './sheet';

const SIDE = 32;
const REVEAL = 0.45;
/** Seconds between the photo and the globe that turns. */
const SWAP = 0.2;
/** Half sides of the projected picture, in planet radii. Saturn brings its rings, so its globe is smaller. */
const REACH_X = 1.15;
const REACH_Y = 1.1;
/** Picture coordinates per planet radius: a globe fills 47% of its square, Saturn's picture is 1280 × 1068. */
const GLOBE = [0.47, 0.47];
const SATURN = [0.5 / 1.15, ((0.5 / 1.15) * 1280) / 1068];

/** A planet on the dome: its photo and, once it was turned, how. */
interface Face {
  author: number;
  body: Body;
  picture: Picture;
  model: Model | null;
  turn: number;
  tilt: number;
  /** 0: the photo. 1: the globe that turns. */
  globe: number;
  aim: 0 | 1;
  /** The photo goes with the globe while it fades: it was still in its pose, with the maps ready, when the hand came. */
  follow: boolean;
}

const texture = () => ({ value: null as Texture | null });
const slot = () => ({ photo: texture(), map: texture(), light: texture(), more: texture(), relief: texture(), globe: { value: createGlobe() } });
type Slot = ReturnType<typeof slot>;

/** The planet of the projected author. Another author, or another body, comes in through a growing circle.
 *  The hand turns the open one: until then it is a photo, which is sharper. */
export function createPlanet(pictures: Pictures, caster: Caster) {
  const sources = orbitArena.map(author => Object.fromEntries(BODIES.map(body => [body, planetSrc(author.id, body)])) as Record<Body, string>);
  const get = (author: number, body: Body) => pictures.get(sources[author][body], body === 'earth' ? 'first' : 'body');
  const scaleOf = (body: Body) => (body === 'saturn' ? SATURN : GLOBE);

  const slots = { from: slot(), to: slot(), other: slot() };
  const uniforms = {
    uFrom: slots.from.photo, uFromMap: slots.from.map, uFromLight: slots.from.light, uFromMore: slots.from.more, uFromRelief: slots.from.relief, uFromGlobe: slots.from.globe,
    uTo: slots.to.photo, uToMap: slots.to.map, uToLight: slots.to.light, uToMore: slots.to.more, uToRelief: slots.to.relief, uToGlobe: slots.to.globe,
    uOther: slots.other.photo, uOtherMap: slots.other.map, uOtherLight: slots.other.light, uOtherMore: slots.other.more, uOtherRelief: slots.other.relief, uOtherGlobe: slots.other.globe,
    uFromScale: { value: GLOBE }, uToScale: { value: GLOBE }, uOrigin: { value: [0, -1] }, uShown: { value: [0, 0, 0] },
    uRadius: { value: 0 }, uFade: { value: 1 }, uHalf: { value: 0 }, uLight: { value: 0 }
  };
  const vertices = (SIDE + 1) ** 2;
  const { mesh, position, points } = createSheet(vertices, gridIndex(SIDE, SIDE), projectionMaterial(uniforms, PASS_AT, PLANET), ORDER.planet);
  const at = new Float32Array(vertices * 2);
  for (let n = 0; n < vertices; n++) {
    at[n * 2] = (((n % (SIDE + 1)) / SIDE) * 2 - 1) * REACH_X;
    at[n * 2 + 1] = (1 - (Math.floor(n / (SIDE + 1)) / SIDE) * 2) * REACH_Y;
  }
  mesh.geometry.setAttribute('at', new BufferAttribute(at, 2));

  const face = (author: number, body: Body): Face => ({ author, body, picture: get(author, body), model: null, turn: 0, tilt: 0, globe: 0, aim: 0, follow: false });
  const is = (one: Face | null, author: number, body: Body) => one !== null && one.author === author && one.body === body;
  let from = face(0, 'earth');
  let to = from;
  let other: Face | null = null;
  let time = 1;

  /** The circle starts at the wedge: below the planet, from the side the globe turned. A new body starts in the middle. */
  function reveal(next: Face, { shot, calm }: Core, globe: { x: number; y: number; r: number }) {
    from = to;
    to = next;
    time = 0;
    let x = 0;
    let y = 0;
    if (from.author !== to.author) {
      const side = to.author === mod(from.author + 1, AUTHORS) ? 1 : -1;
      const radius = shot.planetSize / 2;
      x = (globe.x + side * globe.r * 0.5 - shot.planetX) / radius;
      y = (shot.planetY - globe.y) / radius;
      const n = Math.max(1, Math.hypot(x, y) / 1.1);
      x /= n;
      y /= n;
    }
    uniforms.uOrigin.value[0] = x;
    uniforms.uOrigin.value[1] = y;
    uniforms.uRadius.value = calm ? -1 : 0;
    uniforms.uFade.value = 0;
  }

  /* ---------- the hand ---------- */
  const faces = () => [from, to, other];
  const free = () => pictures.release('map', faces().flatMap(one => filesOf(one?.model ?? null)));
  /** The face the hand turns, and the one beside it. Another one leaves the old at its angle and starts from its photo. */
  let held: Face | null = null;
  let beside: Face | null = null;
  let rested = 0;

  /** The maps are large: they come when the planet that opened stays, and go when it closes. */
  function rest(dt: number): boolean {
    if (rested >= REST) return false;
    rested += dt * 1000;
    if (rested < REST) return true;
    for (const one of [held, other]) if (one) one.model ??= fetchModel(pictures, orbitArena[one.author].id, one.body);
    free();
    return false;
  }
  function turn(open: Face | null, { spin, shot }: Core, dt: number): boolean {
    if (open !== held || other !== beside) {
      // A planet that did not leave the dome yet goes on from where it was.
      if (open !== held) spin.set(open?.globe ? open.turn : 0, open?.globe ? open.tilt : 0);
      held = open;
      beside = other;
      rested = 0;
    }
    let moving = held !== null && rest(dt);
    if (held && rested >= REST && isLost(held.model)) spin.set(0, 0);
    for (const one of [held, held && other]) {
      if (!one) continue;
      one.turn = spin.turn.x;
      one.tilt = spin.tilt.x;
      const ready = isReady(one.model);
      one.aim = ready && !spin.home ? 1 : 0;
      if (spin.home) one.follow = ready;
    }
    for (const one of new Set(faces())) {
      if (!one || one.globe === one.aim) continue;
      one.globe = clamp(one.aim, one.globe - dt / SWAP, one.globe + dt / SWAP);
      moving = true;
    }
    if (!held && time >= 1 && to.model && !to.globe) {
      to.model = null;
      free();
    }
    spin.ready = held !== null && time >= 1 && isReady(held.model) && (!other || isReady(other.model));
    if (held) spin.grip = (shot.planetSize / 2) * gripOf(poseOf(orbitArena[held.author].id, held.body), held.body);
    return moving;
  }

  /** `seen`: a globe that is not on the dome costs nothing. */
  function fill({ photo, map, light, more, relief, globe }: Slot, one: Face, seen: boolean) {
    const model = isReady(one.model) ? one.model : null;
    const empty = one.picture.texture;
    photo.value = empty;
    // A freed map that stayed here would go back to the GPU.
    map.value = model?.map.texture ?? empty;
    light.value = model?.light.texture ?? empty;
    more.value = model?.more?.texture ?? empty;
    relief.value = model?.relief?.texture ?? empty;
    globe.value.shown = seen ? one.globe : 0;
    globe.value.follow = one.follow ? 1 : 0;
    if (model && globe.value.shown) aimGlobe(globe.value, model.pose, one.body, one.turn, one.tilt);
  }

  return {
    mesh,
    /** `light`: 0 to 1. Says whether a change is still running. */
    draw(core: Core, dt: number, light: number, globe: { x: number; y: number; r: number }): boolean {
      const { view, shot, rig, calm } = core;
      const open = view.place === 'author';
      const body = open ? view.body : 'earth';
      const author = authorInFront(rig);
      const next = is(to, author, body) ? to : face(author, body);
      if (next !== to && next.picture.ready) reveal(next, core, globe);
      if (!open || view.other === null) other = null;
      else if (!is(other, view.other, body)) other = face(view.other, body);
      if (time < 1) {
        time = Math.min(1, time + dt / REVEAL);
        if (calm) uniforms.uFade.value = time;
        else uniforms.uRadius.value = (1 - (1 - time) ** 2.4) * (Math.hypot(uniforms.uOrigin.value[0], uniforms.uOrigin.value[1]) + 1.6);
        if (time >= 1) {
          from = to;
          pictures.release('body', [to.picture, next.picture, other?.picture ?? null]);
          free();
        }
      }
      // Closed, a planet goes back to its photo. One that is waiting for the next stays as it was left.
      if (!open && next === to) {
        to.aim = 0;
        to.follow = false;
      }
      const moving = turn(open && next === to ? to : null, core, dt);

      fill(slots.from, from, time < 1);
      fill(slots.to, to, true);
      fill(slots.other, other ?? to, other !== null);
      uniforms.uFromScale.value = scaleOf(from.body);
      uniforms.uToScale.value = scaleOf(to.body);
      uniforms.uShown.value[0] = from.picture.shown;
      uniforms.uShown.value[1] = to.picture.shown;
      uniforms.uShown.value[2] = other?.picture.shown ?? 0;
      uniforms.uHalf.value = other ? 1 : 0;
      uniforms.uLight.value = shot.planetAlpha * light * (0.96 + 0.04 * rig.swell.x);

      mesh.visible = uniforms.uLight.value > 0.01;
      if (mesh.visible) {
        const radius = (shot.planetSize / 2) * (1 + 0.025 * rig.swell.x);
        for (let n = 0; n < vertices; n++) caster.cast(shot.planetX + at[n * 2] * radius, shot.planetY - at[n * 2 + 1] * radius, points, n * 3);
        position.needsUpdate = true;
      }
      return moving || time < 1;
    }
  };
}
