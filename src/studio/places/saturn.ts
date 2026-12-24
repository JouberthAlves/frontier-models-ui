import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataTexture, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, RGBAFormat, RGFormat, SRGBColorSpace, Vector2, type Quaternion, type Vector3 } from 'three';
import { orbitArena } from '../../data/archive';
import { ringsSrc } from '../../data/assets';
import { poseOf } from '../../data/poses';
import { insist, loadImage } from '../../lib/images';
import { mix, smooth } from '../../lib/math';
import { VEIL, VEIL_VERTEX } from '../glsl/planet';
import type { Kit } from './place';

const LONG = 1024;
/** Steps from edge to edge that the light reads. */
const STOPS = 256;
const SEGMENTS = 256;

/** Tries for the rings, some minutes in all: a planet that came without them would never get them. */
const TRIES = 16;

/** The rings of one author, from the inner edge to the outer. */
interface Film {
  lit: DataTexture;
  dark: DataTexture;
  /** How much they cover, 0 to 255, in `STOPS` steps. */
  cover: Uint8Array;
}

function strip(pixels: Uint8ClampedArray, row: number): DataTexture {
  const data = new Uint8Array(LONG * 4);
  for (let x = 0; x < LONG; x++) {
    for (let k = 0; k < 3; k++) data[x * 4 + k] = pixels[(row * LONG + x) * 4 + k];
    data[x * 4 + 3] = pixels[(LONG + x) * 4];
  }
  const texture = new DataTexture(data, LONG, 1, RGBAFormat);
  texture.colorSpace = SRGBColorSpace;
  return soft(texture);
}
function soft(texture: DataTexture) {
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** The file has three rows that must not run into each other: colour on the side of the lamp, cover, the other side. */
async function readFilm(author: number): Promise<Film | null> {
  const image = await loadImage(ringsSrc(orbitArena[author].id));
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [LONG, 3];
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!image || !context) return null;
  context.drawImage(image, 0, 0, LONG, 3);
  const { data } = context.getImageData(0, 0, LONG, 3);
  const cover = new Uint8Array(STOPS);
  const step = LONG / STOPS;
  for (let i = 0; i < STOPS; i++) {
    let sum = 0;
    for (let x = i * step; x < (i + 1) * step; x++) sum += data[(LONG + x) * 4];
    cover[i] = sum / step;
  }
  return { lit: strip(data, 0), dark: strip(data, 2), cover };
}

/** A circle around y. `uv.x`: 0 at the inner edge, 1 at the outer. */
function disc(): BufferGeometry {
  const positions = new Float32Array((SEGMENTS + 1) * 6);
  const uvs = new Float32Array((SEGMENTS + 1) * 4);
  const index: number[] = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    const turn = (i / SEGMENTS) * Math.PI * 2;
    for (const side of [0, 1]) {
      positions.set([Math.sin(turn), 0, Math.cos(turn)], (i * 2 + side) * 3);
      uvs[(i * 2 + side) * 2] = side;
    }
    if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  return geometry;
}

/** The rings of Saturn: a printed film that comes out of the globe, lets some light through and shades the rest. Two
 *  authors side by side have half of them each. */
export function createSaturn(kit: Kit) {
  const { light } = kit;
  const films = new Map<number, Promise<Film | null>>();
  const geometry = disc();
  const halves = [-1, 1].map(side => {
    const uniforms = { uLit: { value: null as DataTexture | null }, uDark: { value: null as DataTexture | null }, uSize: { value: new Vector2(1, 1) }, uHalf: { value: side } };
    const material = kit.materials.surface({ vertex: VEIL_VERTEX, fragment: VEIL, uniforms, thin: true, transparent: true });
    material.premultipliedAlpha = true;
    material.depthWrite = false;
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    return { mesh, uniforms };
  });
  const stops = new Uint8Array(STOPS * 2);
  const veil = soft(new DataTexture(stops, STOPS, 1, RGFormat));
  light.uVeil.value = veil;
  const place = new Matrix4();
  let authors: [number, number | null] | null = null;
  let asked = 0;

  return {
    meshes: halves.map(({ mesh }) => mesh),
    /** Resolves when the rings of an author can be drawn, or could not be had. */
    load(author: number): Promise<Film | null> {
      const read = async () => {
        const film = await readFilm(author);
        if (!film) throw new Error('No rings');
        return film;
      };
      const film = films.get(author) ?? insist(read, TRIES);
      films.set(author, film);
      return film;
    },
    /** Whose rings come out next. */
    async choose(left: number, right: number | null) {
      const mine = ++asked;
      // While theirs are on the way nobody wears the rings of the one before.
      authors = authors?.[0] === left ? [left, null] : null;
      const pair = [await this.load(left), right === null ? null : await this.load(right)];
      if (mine !== asked) return;
      authors = [left, right];
      pair.forEach((film, i) => {
        // Without them that half has none: better than the rings of somebody else.
        halves[i].uniforms.uLit.value = film?.lit ?? null;
        halves[i].uniforms.uDark.value = film?.dark ?? null;
        for (let k = 0; k < STOPS; k++) stops[k * 2 + i] = film?.cover[k] ?? 0;
      });
      veil.needsUpdate = true;
      kit.wake();
    },
    /** `out`: 0 inside the globe, 1 in their place. `divide`: 1 when the second author has half of them. `right`: to
     *  the side of that half. */
    write(out: number, turn: Quaternion, middle: Vector3, divide: number, right: Vector3) {
      const there = authors !== null && out > 0.001;
      const shared = there && authors![1] !== null && divide > 0;
      halves[0].mesh.visible = there && halves[0].uniforms.uLit.value !== null;
      halves[1].mesh.visible = shared && halves[1].uniforms.uLit.value !== null;
      light.uVeilAt.value.set(middle.x, middle.y, middle.z, there ? smooth(out * 3) : 0);
      if (!authors || !there) return;
      halves[0].uniforms.uHalf.value = shared ? -1 : 0;
      light.uVeilAxis.value.set(0, 1, 0).applyQuaternion(turn);
      if (shared) light.uVeilCut.value.set(right.x, right.y, right.z, (1 - divide) * 2.6);
      else light.uVeilCut.value.set(0, 0, 0, 1);
      const sizes = authors.map((author, i) => {
        const rings = poseOf(orbitArena[author ?? authors![0]].id, 'saturn')?.rings ?? { inner: 1.2, outer: 2.3 };
        return halves[i].uniforms.uSize.value.set(mix(0.5, rings.inner, out), mix(0.84, rings.outer, out));
      });
      light.uVeilSize.value.set(sizes[0].x, sizes[0].y, sizes[1].x, sizes[1].y);
      place.makeRotationFromQuaternion(turn).setPosition(middle);
      for (const { mesh } of halves) mesh.matrix.copy(place);
    },
    dispose() {
      geometry.dispose();
      veil.dispose();
      films.forEach(film => void film.then(made => made && [made.lit, made.dark].forEach(texture => texture.dispose())));
    }
  };
}
