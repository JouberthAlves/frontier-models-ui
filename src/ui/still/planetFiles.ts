import { orbitArena } from '../../data/archive';
import { mapSrc, ringsSrc } from '../../data/assets';
import { inkOf, poseOf } from '../../data/poses';
import { loadImage } from '../../lib/images';
import { clamp, mix } from '../../lib/math';
import type { Body } from '../../state/store';
import { pieceOf, taken } from './photos';
import { createPainter, WHITE, type Film, type Painter, type Skin } from './planetPaint';
import type { Vec } from './planetMath';

// The files that an open planet is drawn from, read into numbers once.

function pixels(image: HTMLImageElement, w: number, h: number): Uint8ClampedArray | null {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [w, h];
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context?.drawImage(image, 0, 0, w, h);
  return context?.getImageData(0, 0, w, h).data ?? null;
}
const linear = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));

/** The table of the light has twice the px of its photo: between two of them the eye sees no step. */
const FINER = 2;
/** The photo of the white ball: what the lamp, the room and the varnish give, one square each, as the root of half. */
async function readLight(): Promise<Painter | null> {
  const image = await loadImage(pieceOf('planet-light'));
  if (!image) return null;
  const small = image.naturalHeight;
  const from = pixels(image, small * 3, small);
  if (!from) return null;
  const size = small * FINER;
  const data = new Float32Array(size * size * 8);
  const value = (tile: number, x: number, y: number, k: number) => 2 * (from[(y * small * 3 + tile * small + x) * 4 + k] / 255) ** 2;
  const between = (tile: number, x: number, y: number, k: number) => {
    const [u, v] = [x, y].map(at => clamp((at + 0.5) / FINER - 0.5, 0, small - 1.001));
    const [i, j] = [Math.floor(u), Math.floor(v)];
    return mix(mix(value(tile, i, j, k), value(tile, i + 1, j, k), u - i), mix(value(tile, i, j + 1, k), value(tile, i + 1, j + 1, k), u - i), v - j);
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const at = (y * size + x) * 8;
      // The lamp has one colour: its green says how much of it there is.
      data[at] = between(0, x, y, 1);
      for (let k = 0; k < 3; k++) {
        data[at + 1 + k] = between(1, x, y, k);
        data[at + 4 + k] = between(2, x, y, k);
      }
    }
  return createPainter({ size, data, eye: taken.light.eye as Vec, lamp: taken.light.lamp as Vec });
}
/** What is read once and kept. A file that did not come is asked for again by the next one who wants it: the connection may
 *  be back. */
function keep<K, T>(known: Map<K, Promise<T | null>>, key: K, read: () => Promise<T | null>): Promise<T | null> {
  const one =
    known.get(key) ??
    read().then(made => {
      if (!made) known.delete(key);
      return made;
    });
  known.delete(key);
  known.set(key, one);
  return one;
}
const light = new Map<string, Promise<Painter | null>>();
export const loadPainter = () => keep(light, 'light', readLight);

/** Less flat than a px: drawn as a perfect ball. */
const ROUND = 0.985;
/** A map as it comes out of the press: the ink a little fuller than on a screen (`printed` in studio/glsl/varnish.ts). */
async function readSkin(author: number, body: Body): Promise<Skin | null> {
  const { id } = orbitArena[author];
  const image = await loadImage(mapSrc(id, body));
  if (!image) return null;
  const [w, h] = [image.naturalWidth, image.naturalHeight];
  const data = pixels(image, w, h);
  if (!data) return null;
  const flat = poseOf(id, body)?.flat ?? 1;
  const [much, contrast] = inkOf(id, body);
  const press = Float32Array.from(linear, c => (much * c ** contrast) ** 1.1 * WHITE);
  const ink = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [press[data[i]], press[data[i + 1]], press[data[i + 2]]];
    const grey = -0.1 * (0.3 * r + 0.6 * g + 0.1 * b);
    ink[i] = Math.min(65535, Math.max(0, (r * 1.1 + grey) * 1.15));
    ink[i + 1] = Math.min(65535, Math.max(0, (g * 1.1 + grey) * 1.1));
    ink[i + 2] = Math.min(65535, Math.max(0, (b * 1.1 + grey) * 1.05));
  }
  return { ink, w, h, flat: flat > ROUND ? 1 : flat };
}

/** The rings of Saturn: three rows of the file, from the inner edge to the outer. */
async function readFilm(author: number): Promise<Film | null> {
  const { id } = orbitArena[author];
  const rings = poseOf(id, 'saturn')?.rings;
  const image = rings && (await loadImage(ringsSrc(id)));
  const long = image?.naturalWidth ?? 0;
  const data = image && pixels(image, long, 3);
  if (!data) return null;
  const [lit, dark, cover] = [new Float32Array((long + 1) * 3), new Float32Array((long + 1) * 3), new Float32Array(long + 1)];
  for (let x = 0; x < long; x++) {
    for (let k = 0; k < 3; k++) {
      lit[x * 3 + 3 + k] = lit[x * 3 + k] + linear[data[x * 4 + k]];
      dark[x * 3 + 3 + k] = dark[x * 3 + k] + linear[data[(2 * long + x) * 4 + k]];
    }
    cover[x + 1] = cover[x] + data[(long + x) * 4] / 255;
  }
  return { lit, dark, cover, ...rings };
}

/** A few large maps in memory, and no more: the last ones asked for. */
const KEPT = 4;
const skins = new Map<string, Promise<Skin | null>>();
export function loadSkin(author: number, body: Body): Promise<Skin | null> {
  const skin = keep(skins, `${author} ${body}`, () => readSkin(author, body));
  for (const old of skins.keys()) if (skins.size > KEPT) skins.delete(old);
  return skin;
}
const films = new Map<number, Promise<Film | null>>();
export const loadFilm = (author: number) => keep(films, author, () => readFilm(author));

/** Everything a planet needs to be drawn at once. */
export const readyPlanet = ({ author, other, body }: { author: number; other: number | null; body: Body }) =>
  Promise.all([loadPainter(), ...[author, other].flatMap(who => (who === null ? [] : [loadSkin(who, body), body === 'saturn' ? loadFilm(who) : null]))]);
