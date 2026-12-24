import { fileAt } from '../../data/address';
import { orbitArena, racingArena } from '../../data/archive';
import { mix } from '../../lib/math';
import { clearWords, type Move } from '../../studio/clear';
import type { Layout, Rect, View } from '../../studio/types';
import measured from './photos.json';

// The photos of the studio (public/still) and what scripts/still.mjs measured on them. Every number is in the px of the
// window they were taken from, counted from the top left corner of the photo; a file may be larger than that.

/** One photo, wider and higher than any window needs. */
export interface Photo {
  w: number;
  h: number;
  /** The point of the studio that the framing places, and px per unit there. */
  at: number[];
  /** px of each file across, the larger one first. */
  files: number[];
  /** Middle of the globe and its radius. */
  globe: number[];
  /** The lens, from the middle of the globe: to the right, up and towards the visitor, in radii. */
  eye: number[];
  /** The rings: the way their axis points, how high on it they are, and the edges of each one from the middle. */
  plane: number[];
  radii: number[];
  /** Box around the rings. */
  rings: number[];
  /** Front of the drawer. */
  drawer: number[];
  /** Which way paper casts its shadow. */
  shadow: number[];
  /** Racing: each row along its ledge, from the left: x, y, and the y of the top of its photos. */
  rows?: number[][];
  /** Racing: corners of the print that is so many photos away from the front one of the elected row, every half photo
   *  from `SLOTS` to the left to `SLOTS` to the right. */
  slots?: number[][];
  /** Orbitarium: the part of the photo that has the globe, which there is a file of for each author. */
  piece?: number[];
  /** An open planet: what of the stand is in front of it. */
  cup?: number[];
  /** Closed convex lines around the dark pieces of the model, which no word of the page may lie on, and around what has to
   *  stay in the window: the ones that the place gives to `clearShot` (studio/shots.ts). */
  dark?: number[][];
  kept?: number[];
}
export const SLOTS = 4;

/** Rows of [width over height of the free window, x and y of the point in shares of it, px per unit over its height]. */
type Framing = Partial<Record<'beside' | 'over' | 'low', number[][]>>;
/** All of it, and the light on the white ball that planets are drawn with. */
export const taken: { front: string; light: { eye: number[]; lamp: number[] }; framings: object; photos: object } = measured;
const framings = taken.framings as Record<string, Framing>;
export const photos = taken.photos as Record<string, Photo>;
/** The author whose wedge is in front in the photo of the opening. */
export const front: number = Math.max(0, orbitArena.findIndex(({ id }) => id === taken.front));

/** The file for a photo that is shown `share` as large as it was taken, or one that goes on it. */
export function fileOf(key: string, share: number): string {
  const { w, files } = photos[key];
  const px = w * share * Math.min(window.devicePixelRatio || 1, 2);
  const small = files.length > 1 && files[1] > px * 0.92;
  return fileAt(`still/${key}${small ? '-small' : ''}.webp`);
}
export const pieceOf = (name: string) => fileAt(`still/${name}.webp`);
/** A photo of a lap, for the prints of a row. */
export const printOf = (game: number, photo: number) => fileAt(`still/laps/${racingArena[game].id}/${photo}.webp`);

/** Of the lens of the studio, in px of the page: see studio/shots.ts. */
export const focalOf = (height: number) => height / 2 / Math.tan((26 * Math.PI) / 360);
/** The text stands beside the model, not under it. */
export const isBeside = ({ width, free }: Layout) => free.x > 0.08 * width;
/** The free window of the page, never narrower than this: as in studio/shots.ts. */
const LEAST = 80;
export function windowOf({ width, height, free }: Layout): Rect {
  const [w, h] = [Math.max(LEAST, free.w), Math.max(LEAST, free.h)];
  return { x: Math.max(0, Math.min(free.x, width - w)), y: Math.max(0, Math.min(free.y, height - h)), w, h };
}

/** Width over height under which a window that lies is almost a square. */
const SQUARISH = 1.3;
/** Which photo a place shows. A low window and an upright one have room for three rows of the stands. */
export function photoOf({ place, game, body }: View, layout: Layout): string {
  const shape = isBeside(layout) ? 'lying' : 'upright';
  if (place === 'racing' || place === 'race') return `${place}-${racingArena[game].id}-${layout.width > layout.height && layout.height >= 560 ? 'all' : 'few'}`;
  // Seen from as far as in a squarish window the rings lie flatter: from closer they would open under the words.
  if (place === 'author') return `${body === 'saturn' ? 'saturn' : 'planet'}-${shape === 'lying' && layout.width < SQUARISH * layout.height ? 'square' : shape}`;
  return `${place}-${shape}`;
}
export const globeOf = (author: number, orbitarium: string) => `globe-${orbitArena[author].id}-${orbitarium.split('-').pop()}`;

/** Where the studio would put its subject in this window. */
export function frameIn({ place, body }: View, layout: Layout, free = windowOf(layout)) {
  const framing = framings[place === 'race' ? 'racing' : place === 'author' ? (body === 'saturn' ? 'saturn' : 'planet') : place];
  const rows = (isBeside(layout) ? (layout.height < 560 && framing.low) || framing.beside : framing.over) ?? [];
  const aspect = free.w / free.h;
  const next = Math.max(1, rows.findIndex(([shape]) => shape >= aspect));
  const [a, b] = rows[rows.length - 1][0] < aspect ? [rows[rows.length - 1], rows[rows.length - 1]] : [rows[next - 1], rows[next]];
  const t = b[0] > a[0] ? Math.min(1, Math.max(0, (aspect - a[0]) / (b[0] - a[0]))) : 0;
  const [x, y, scale] = [1, 2, 3].map(k => mix(a[k], b[k], t));
  return { x: free.x + x * free.w, y: free.y + y * free.h, scale: scale * free.h };
}

/** Where a photo lies on the page: its corner, and how large it is over how it was taken. */
export interface Laid {
  k: number;
  x: number;
  y: number;
}
/** The photo with its subject exactly where the studio would have it. Where it ends inside the window, `Room.tsx` goes on
 *  with the table at its edges. */
export function lay({ at: [ax, ay, unit] }: Photo, to: { x: number; y: number; scale: number }): Laid {
  const k = to.scale / unit;
  return { k, x: to.x - k * ax, y: to.y - k * ay };
}

const boxOf = (line: number[]): Rect => {
  const [xs, ys] = [0, 1].map(from => line.filter((_, i) => i % 2 === from));
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
};

/** A photo moves as the studio moves its camera: no word of the page lies on a dark piece of the model. */
export function clearOf(photo: Photo, to: { x: number; y: number; scale: number }, layout: Layout) {
  const { dark, kept } = photo;
  if (!dark || !kept) return to;
  const { width, height, words } = layout;
  const free = windowOf(layout);
  const seen = (line: number[]) => (move: Move) => {
    const { k, x, y } = lay(photo, { x: to.x + move.x, y: to.y + move.y, scale: to.scale * move.k });
    return line.map((n, i) => (i % 2 ? y : x) + k * n);
  };
  const { x, y, k } = clearWords({
    dark: dark.map(seen),
    kept: move => boxOf(seen(kept)(move)),
    room: { x: free.x, y: free.y, w: width - free.x, h: height - free.y },
    words,
    height
  });
  return { x: to.x + x, y: to.y + y, scale: to.scale * k };
}
