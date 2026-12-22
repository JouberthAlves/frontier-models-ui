import { BufferAttribute, DynamicDrawUsage, Group, type ShaderMaterial, type Texture } from 'three';
import { compact, lapSrc, photoSrc, REST } from '../data/assets';
import { racingArena, sceneSrc } from '../data/archive';
import { alongToX, curveY, xToAlong } from './band';
import type { Core } from './core';
import type { Caster } from './framing';
import { GAMES, PHOTOS } from './geometry';
import { clamp01, mix } from './math';
import type { Picture, Pictures } from './pictures';
import type { View } from './types';
import { createSheet, gridIndex, ORDER, PASS_AT, projectionMaterial } from './sheet';

const COLUMNS = 80;
const LINES = 3;
/** A cropped photo loses a little less from the road than from the sky. */
const CROP_FROM_BELOW = 0.46;
const VERTICES = (COLUMNS + 1) * (LINES + 1);
const index = gridIndex(COLUMNS, LINES);

// vAt.x: photos to the right of the front one. The lap advances to the left, the fixed scenes to the right.
const PHOTO_ROW = /* glsl */ `
  varying vec2 vAt;
  uniform sampler2D uSheet, uLarge, uBefore, uScene, uAfter;
  uniform vec3 uSceneShown;
  uniform float uFront, uLargeAt, uLargeShown, uSceneAt, uScenes, uFocus, uLit, uGain, uHover, uShown, uLight;
  vec3 photo(float n, vec2 p, vec2 dx, vec2 dy) {
    vec2 cell = vec2(mod(n, 5.), 7. - floor((n + .5) / 5.)), grid = vec2(5., 8.);
    return textureGrad(uSheet, (cell + clamp(p, .01, .99)) / grid, dx / grid, dy / grid).rgb;
  }
  void main() {
    vec2 dx = dFdx(vAt), dy = dFdy(vAt);
    float lap = uFront + .5 - vAt.x, n = floor(lap);
    vec2 p = vec2(1. - fract(lap), vAt.y);
    float edge = min(p.x, 1. - p.x), away = abs(n - uFront);
    float index = floor(mod(n + .5, 40.));
    vec3 c = photo(index, p, dx, dy) * uShown;
    if (index == uLargeAt) c = mix(c, textureGrad(uLarge, p, dx, dy).rgb, uLargeShown);
    if (uScenes > 0.) {
      float at = uSceneAt + .5 + vAt.x, k = floor(at) - floor(uSceneAt + .5);
      vec2 q = vec2(fract(at), vAt.y);
      vec4 scene = abs(k) > 1.5 ? vec4(0.)
        : k < -.5 ? vec4(textureGrad(uBefore, q, dx, dy).rgb, uSceneShown.x)
        : k > .5 ? vec4(textureGrad(uAfter, q, dx, dy).rgb, uSceneShown.z)
        : vec4(textureGrad(uScene, q, dx, dy).rgb, uSceneShown.y);
      c = mix(c, scene.rgb, uScenes * scene.a);
      edge = mix(edge, min(q.x, 1. - q.x), uScenes);
      away = mix(away, abs(floor(at) - uSceneAt), uScenes);
    }
    if (n == uHover) c = mix(c, vec3(1.), .12);
    float front = 1. - smoothstep(.35 + uLit, .8 + uLit, away);
    float mask = smoothstep(.012, .012 + fwidth(vAt.x), edge);
    // An open photo hides the wall behind it, or its shadows would glow.
    project(c * uGain * mix(1., front, uFocus * .92), uLight * mask, uFocus * front * mask * .8 * uLight);
  }`;

// Room for the next game: only a dashed outline.
const EMPTY_ROW = /* glsl */ `
  varying vec2 vAt;
  uniform float uLight;
  void main() {
    vec2 p = vec2(fract(vAt.x + .5), vAt.y), e = min(p, 1. - p) / fwidth(vAt);
    float line = 1. - smoothstep(1., 2., min(e.x, e.y));
    float dash = step(.5, fract(e.x < e.y ? p.y * 4. + .25 : p.x * 7. + .25));
    project(vec3(.9, .87, .81), line * dash * .45 * uLight, 0.);
  }`;

type Strip = { game: number; middle: number; pictures: (Picture | null)[] };
/** Large version of the front photo, and the photo the ring is resting on: -1 while it turns. */
type Large = { photo: number; picture: Picture | null; resting: number; timer: number };
const uniform = <T>(value: T) => ({ value });
const texture = () => uniform<Texture | null>(null);

function rowSheet(material: ShaderMaterial) {
  const sheet = createSheet(VERTICES, index, material, ORDER.rows);
  const at = new BufferAttribute(new Float32Array(VERTICES * 2), 2).setUsage(DynamicDrawUsage);
  sheet.mesh.geometry.setAttribute('at', at);
  return { ...sheet, at };
}

/** Rows of lap photos around the room. */
export function createRows(pictures: Pictures, caster: Caster) {
  const rows = racingArena.map(game => {
    const uniforms = {
      uSheet: texture(), uLarge: texture(), uBefore: texture(), uScene: texture(), uAfter: texture(),
      uSceneShown: uniform([0, 0, 0]),
      uFront: uniform(0), uLargeAt: uniform(-1), uLargeShown: uniform(0), uSceneAt: uniform(0), uScenes: uniform(0), uFocus: uniform(0), uLit: uniform(0),
      uGain: uniform(1), uHover: uniform(0), uShown: uniform(0), uLight: uniform(0)
    };
    const sheet = rowSheet(projectionMaterial(uniforms, PASS_AT, PHOTO_ROW));
    const strip: Strip = { game: -1, middle: -1, pictures: [null, null, null] };
    const large: Large = { photo: -1, picture: null, resting: -1, timer: 0 };
    return { sheet, uniforms, game, strip, large, lap: pictures.get(lapSrc(game.id), 'first') };
  });
  const empty = { uLight: uniform(0) };
  const sheets = [...rows.map(row => row.sheet), rowSheet(projectionMaterial(empty, PASS_AT, EMPTY_ROW))];
  const group = new Group();
  group.add(...sheets.map(sheet => sheet.mesh));

  function lay({ layout, shot, rows: boxes }: Core, i: number, frontAlong: number) {
    const { points, position, at, mesh } = sheets[i];
    const row = boxes[i];
    mesh.visible = row.h > 1;
    if (!mesh.visible) return;
    const half = (layout.width / 2) * 1.08;
    const low = (1 - row.crop) * CROP_FROM_BELOW;
    for (let line = 0; line <= LINES; line++) {
      for (let j = 0; j <= COLUMNS; j++) {
        const n = line * (COLUMNS + 1) + j;
        const along = mix(-half, half, j / COLUMNS);
        const x = alongToX(along, layout.width, shot);
        caster.cast(x, curveY(row.y + (row.h * line) / LINES, x, layout.width, shot), points, n * 3);
        at.array[n * 2] = (along - frontAlong) / row.w;
        at.array[n * 2 + 1] = low + row.crop * (1 - line / LINES);
      }
    }
    position.needsUpdate = at.needsUpdate = true;
  }

  /** The photo of the sheet is small for an open row: once the ring rests on it, the large one comes in over it. */
  function sharpen({ large, game }: (typeof rows)[number], resting: number) {
    if (large.resting === resting) return;
    large.resting = resting;
    window.clearTimeout(large.timer);
    if (resting < 0) return;
    large.timer = window.setTimeout(() => {
      large.photo = resting;
      large.picture = pictures.get(photoSrc(game.id, resting), 'lap');
      pictures.release('lap', rows.map(row => row.large.picture));
    }, REST);
  }

  /** The fixed scenes around the front one, from the numbers of the open game. */
  function sceneStrip(strip: Strip, i: number, view: View, middle: number) {
    if (strip.game === view.game && strip.middle === middle) return;
    strip.game = view.game;
    strip.middle = middle;
    for (const k of [0, 1, 2]) {
      const n = racingArena[view.game].scenes?.[middle + k - 1]?.n;
      const { id, scenes } = rows[i].game;
      // A phone draws at one pixel per point: the small file already fills it.
      strip.pictures[k] = scenes?.some(scene => scene.n === n) ? pictures.get(sceneSrc(id, n ?? 1, compact ? 640 : 1600), 'scene') : null;
    }
    pictures.release('scene', rows.flatMap(row => row.strip.pictures));
  }
  let sceneOpen = false;
  let lapOpen = false;

  return {
    group,
    /** `project`: 0 to 1, the rows light up from the bottom. */
    draw(core: Core, project: number) {
      const { rig, shot, view, layout, hover } = core;
      const frontAlong = xToAlong(shot.frontX, layout.width, shot);
      const light = (i: number) => clamp01(project * 2.6 - (GAMES - 1 - i) * 0.24);
      let anyFocus = 0;
      for (const focus of rig.focus) anyFocus = Math.max(anyFocus, focus.x);
      for (let i = 0; i <= GAMES; i++) lay(core, i, frontAlong);
      empty.uLight.value = light(GAMES - 1);

      rows.forEach((row, i) => {
        const { uniforms: u, lap, strip, large } = row;
        const focus = rig.focus[i].x;
        const front = rig.trail[i];
        const turns = Math.floor(front / PHOTOS) * PHOTOS;
        const still = front === rig.lap.target && Number.isInteger(front);
        sharpen(row, rig.focus[i].target && still && view.scene === null ? front - turns : -1);
        if (!focus) large.picture = null;
        u.uSheet.value = lap.texture;
        u.uLarge.value = (large.picture ?? lap).texture;
        u.uLargeAt.value = large.photo;
        u.uLargeShown.value = large.picture?.shown ?? 0;
        u.uShown.value = lap.shown;
        u.uLight.value = light(i) * mix(0.93, 1, focus);
        u.uFront.value = front - turns;
        u.uHover.value = hover?.kind === 'row' && hover.index === i && hover.photo !== undefined ? hover.photo - turns : -1000;
        u.uFocus.value = focus;
        u.uLit.value = rig.lit.x;
        // The closed rows around an open one step back.
        u.uGain.value = mix(0.86 + 0.14 * rig.grow[i].x - 0.28 * anyFocus, 1, focus);

        const scenes = view.place === 'race' && (i === view.game || i === view.other) ? rig.scenes.x : 0;
        u.uScenes.value = scenes;
        if (!scenes) {
          // A freed picture that stayed here would go back to the GPU.
          u.uBefore.value = u.uScene.value = u.uAfter.value = lap.texture;
          return;
        }
        sceneOpen = true;
        sceneStrip(strip, i, view, Math.round(rig.scene.x));
        const [before, scene, after] = strip.pictures;
        u.uSceneAt.value = rig.scene.x;
        u.uBefore.value = (before ?? lap).texture;
        u.uScene.value = (scene ?? lap).texture;
        u.uAfter.value = (after ?? lap).texture;
        u.uSceneShown.value[0] = before?.shown ?? 0;
        u.uSceneShown.value[1] = scene?.shown ?? 0;
        u.uSceneShown.value[2] = after?.shown ?? 0;
      });

      if (lapOpen && !anyFocus) pictures.release('lap');
      lapOpen = anyFocus > 0;
      if (sceneOpen && !rig.scenes.x) {
        sceneOpen = false;
        for (const { strip } of rows) {
          strip.game = -1;
          strip.pictures.fill(null);
        }
        pictures.release('scene');
      }
    },
    dispose() {
      for (const { large } of rows) window.clearTimeout(large.timer);
    }
  };
}
