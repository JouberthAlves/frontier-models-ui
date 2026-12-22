import { BufferAttribute, type Texture } from 'three';
import { orbitArena } from '../data/archive';
import { planetSrc } from '../data/assets';
import { BODIES, type Body } from '../state/store';
import type { Core } from './core';
import type { Caster } from './framing';
import { AUTHORS } from './geometry';
import { mod } from './math';
import type { Pictures } from './pictures';
import { authorInFront } from './rig';
import { createSheet, gridIndex, ORDER, PASS_AT, projectionMaterial } from './sheet';

const SIDE = 32;
const REVEAL = 0.45;
/** Half sides of the projected picture, in planet radii. Saturn brings its rings, so its globe is smaller. */
const REACH_X = 1.15;
const REACH_Y = 1.1;
/** Picture coordinates per planet radius: a globe fills 47% of its square, Saturn's picture is 1280 × 1068. */
const GLOBE = [0.47, 0.47];
const SATURN = [0.5 / 1.15, ((0.5 / 1.15) * 1280) / 1068];

// vAt: position in planet radii, up is positive.
const PLANET = /* glsl */ `
  varying vec2 vAt;
  uniform sampler2D uFrom, uTo, uOther;
  uniform vec2 uFromScale, uToScale, uOrigin;
  uniform vec3 uShown;
  uniform float uRadius, uFade, uHalf, uLight;
  vec3 body(sampler2D map, vec2 scale) {
    vec2 uv = .5 + vAt * scale, inside = step(abs(uv - .5), vec2(.5));
    return texture2D(map, uv).rgb * inside.x * inside.y;
  }
  void main() {
    float d = length(vAt - uOrigin), w = max(fwidth(d), 1e-5);
    float turned = max(uFade, 1. - smoothstep(uRadius - w, uRadius + w, d));
    vec3 c = mix(body(uFrom, uFromScale) * uShown.x, body(uTo, uToScale) * uShown.y, turned);
    float across = vAt.x / max(fwidth(vAt.x), 1e-5);
    c = mix(c, body(uOther, uToScale) * uShown.z, uHalf * smoothstep(-1., 1., across));
    c *= 1. - uHalf * (1. - smoothstep(1., 2., abs(across)));
    project(c, uLight, 0.);
  }`;

/** The planet of the projected author. Another author, or another body, comes in through a growing circle. */
export function createPlanet(pictures: Pictures, caster: Caster) {
  const sources = orbitArena.map(author => Object.fromEntries(BODIES.map(body => [body, planetSrc(author.id, body)])) as Record<Body, string>);
  const get = (author: number, body: Body) => pictures.get(sources[author][body], body === 'earth' ? 'first' : 'body');
  const scaleOf = (body: Body) => (body === 'saturn' ? SATURN : GLOBE);

  const uniforms = {
    uFrom: { value: null as Texture | null }, uTo: { value: null as Texture | null }, uOther: { value: null as Texture | null },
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

  const face = (author: number, body: Body) => ({ author, body, picture: get(author, body) });
  let from = face(0, 'earth');
  let to = from;
  let time = 1;

  /** The circle starts at the wedge: below the planet, from the side the globe turned. A new body starts in the middle. */
  function reveal(next: ReturnType<typeof face>, { shot, calm }: Core, globe: { x: number; y: number; r: number }) {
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

  return {
    mesh,
    /** `light`: 0 to 1. Says whether a change is still running. */
    draw(core: Core, dt: number, light: number, globe: { x: number; y: number; r: number }): boolean {
      const { view, shot, rig, calm } = core;
      const body = view.place === 'author' ? view.body : 'earth';
      const author = authorInFront(rig);
      const next = author === to.author && body === to.body ? to : face(author, body);
      if (next !== to && next.picture.ready) reveal(next, core, globe);
      const other = view.place === 'author' && view.other !== null ? get(view.other, body) : null;
      if (time < 1) {
        time = Math.min(1, time + dt / REVEAL);
        if (calm) uniforms.uFade.value = time;
        else uniforms.uRadius.value = (1 - (1 - time) ** 2.4) * (Math.hypot(uniforms.uOrigin.value[0], uniforms.uOrigin.value[1]) + 1.6);
        if (time >= 1) {
          from = to;
          pictures.release('body', [to.picture, next.picture, other]);
        }
      }

      uniforms.uFrom.value = from.picture.texture;
      uniforms.uTo.value = to.picture.texture;
      uniforms.uOther.value = (other ?? to.picture).texture;
      uniforms.uFromScale.value = scaleOf(from.body);
      uniforms.uToScale.value = scaleOf(to.body);
      uniforms.uShown.value[0] = from.picture.shown;
      uniforms.uShown.value[1] = to.picture.shown;
      uniforms.uShown.value[2] = other?.shown ?? 0;
      uniforms.uHalf.value = other ? 1 : 0;
      uniforms.uLight.value = shot.planetAlpha * light * (0.96 + 0.04 * rig.swell.x);

      mesh.visible = uniforms.uLight.value > 0.01;
      if (mesh.visible) {
        const radius = (shot.planetSize / 2) * (1 + 0.025 * rig.swell.x);
        for (let n = 0; n < vertices; n++) caster.cast(shot.planetX + at[n * 2] * radius, shot.planetY - at[n * 2 + 1] * radius, points, n * 3);
        position.needsUpdate = true;
      }
      return time < 1;
    }
  };
}
