import { BufferAttribute, Group, NormalBlending, type Mesh, type Texture } from 'three';
import { olderRuns, orbitArena, racingArena } from '../data/archive';
import { lapSrc, planetSrc, thumbSrc } from '../data/assets';
import type { Core } from './core';
import type { Caster } from './framing';
import { PHOTOS } from './geometry';
import { mix, mod } from './math';
import type { Picture, Pictures } from './pictures';
import { createSheet, gridIndex, ORDER, PASS_AT, projectionMaterial } from './sheet';
import type { Plate } from './types';

const SIDE = 4;
const VERTICES = (SIDE + 1) ** 2;
const index = gridIndex(SIDE, SIDE);
const EVERYTHING = [-1e6, 1e6];
/** px over which the list goes out at the ends of its window. */
const FADE = 20;
const at = new BufferAttribute(new Float32Array(VERTICES * 2), 2);
for (let n = 0; n < VERTICES; n++) at.setXY(n, (n % (SIDE + 1)) / SIDE, 1 - Math.floor(n / (SIDE + 1)) / SIDE);

const PLATE = /* glsl */ `
  varying vec2 vAt;
  uniform sampler2D uMap;
  uniform vec4 uCell;
  uniform vec2 uWindow;
  uniform float uShown, uRound, uSlot, uHover, uLight, uFade;
  void main() {
    // The list fades at both ends of its window, as in places.css.
    float light = uLight * smoothstep(uWindow.x, uWindow.x + uFade, gl_FragCoord.y) * (1. - smoothstep(uWindow.y - uFade, uWindow.y, gl_FragCoord.y));
    vec2 fw = fwidth(vAt), q = vAt * 2. - 1., e = min(vAt, 1. - vAt) / fw;
    float r = length(q), w = max(fwidth(r), 1e-5);
    float inside = mix(1., 1. - smoothstep(1. - w, 1., r), uRound);
    float edge = mix(min(e.x, e.y), (1. - r) / w, uRound);
    if (uSlot > .5) {
      float along = uRound > .5 ? atan(q.y, q.x) * 2.8648 : e.x < e.y ? vAt.y * 5. + .25 : vAt.x * 8. + .25;
      float line = (1. - smoothstep(1.5, 2.5, edge)) * step(.5, fract(along));
      gl_FragColor = vec4(.063, .086, .11, inside * line * light);
      return;
    }
    vec3 c = mix(vec3(.151, .195, .225), texture2D(uMap, uCell.xy + vAt * uCell.zw).rgb, uShown);
    gl_FragColor = vec4(c + uHover * .06, inside * light);
    #include <colorspace_fragment>
  }`;

/** The projects of the archive, on the lit wall, exactly over the places the HTML left for them. */
export function createPlates(pictures: Pictures, caster: Caster) {
  const group = new Group();
  const uniform = <T>(value: T) => ({ value });
  const scroll = [0, 0];
  const window_ = uniform(scroll);
  const light = uniform(0);
  const fade = uniform(1);

  function createPlate() {
    const uniforms = {
      uMap: uniform<Texture | null>(null), uCell: uniform([0, 0, 1, 1]), uShown: uniform(0), uRound: uniform(0), uSlot: uniform(0), uHover: uniform(0),
      uWindow: window_, uLight: light, uFade: fade
    };
    const material = projectionMaterial(uniforms, PASS_AT, PLATE);
    material.blending = NormalBlending;
    const sheet = createSheet(VERTICES, index, material, ORDER.plates);
    sheet.mesh.geometry.setAttribute('at', at);
    group.add(sheet.mesh);
    return { ...sheet, uniforms };
  }
  const plates: ReturnType<typeof createPlate>[] = [];
  const picks: (Picture | null)[] = [];
  let open = false;

  function pictureOf({ kind, index: i }: Plate): Picture | null {
    if (kind === 'game') return pictures.get(lapSrc(racingArena[i].id), 'first');
    if (kind === 'author') return pictures.get(planetSrc(orbitArena[i].id, 'earth'), 'first');
    if (kind === 'older' && olderRuns[i].thumb) return pictures.get(thumbSrc(olderRuns[i].id), 'thumb');
    return null;
  }

  return {
    group,
    /** The scroll window is measured on the screen: it means nothing inside the reflection. */
    reflect(on: boolean) {
      window_.value = on ? EVERYTHING : scroll;
    },
    draw({ archive, shot, rig, hover, layout }: Core, dpr: number) {
      light.value = shot.archive;
      group.visible = archive !== null && shot.archive > 0.01;
      if (!archive || !group.visible) {
        if (open) pictures.release('thumb');
        open = false;
        picks.length = 0;
        return;
      }
      open = true;
      fade.value = FADE * dpr;
      scroll[0] = (layout.height - archive.bottom) * dpr;
      scroll[1] = (layout.height - archive.top) * dpr;
      const photo = mod(Math.round(rig.lap.x), PHOTOS);

      archive.plates.forEach((plate, k) => {
        const { uniforms: u, points, position } = (plates[k] ??= createPlate());
        const picture = (picks[k] ??= pictureOf(plate));
        const pointed = hover?.kind === 'plate' && hover.index === k;
        u.uMap.value = picture?.texture ?? null;
        u.uShown.value = picture?.shown ?? 0;
        u.uRound.value = plate.round ? 1 : 0;
        u.uSlot.value = plate.kind === 'slot' ? 1 : 0;
        u.uHover.value = pointed ? 1 : 0;
        const cell = u.uCell.value;
        // A game shows the photo of the stretch where the lap is, an author the globe without its margin.
        if (plate.kind === 'game') {
          cell[0] = (photo % 5) / 5;
          cell[1] = (7 - Math.floor(photo / 5)) / 8;
          cell[2] = 1 / 5;
          cell[3] = 1 / 8;
        } else {
          cell[0] = cell[1] = plate.kind === 'author' ? 0.03 : 0;
          cell[2] = cell[3] = plate.kind === 'author' ? 0.94 : 1;
        }
        const scale = mix(0.8, 1, shot.archive) * (pointed ? 1.05 : 1);
        for (let n = 0; n < VERTICES; n++) {
          const x = plate.x + plate.w * (0.5 + (at.getX(n) - 0.5) * scale);
          const y = plate.y + plate.h * (0.5 - (at.getY(n) - 0.5) * scale);
          caster.cast(x, y, points, n * 3);
        }
        position.needsUpdate = true;
      });
      plates.forEach((plate, k) => ((plate.mesh as Mesh).visible = k < archive.plates.length));
    }
  };
}
