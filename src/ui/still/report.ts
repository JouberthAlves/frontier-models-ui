import { orbitArena } from '../../data/archive';
import { HOLD, poseOf } from '../../data/poses';
import { clamp, mix, mod, RAD } from '../../lib/math';
import { PHOTOS } from '../../lib/lap';
import { spotsIn, TALL, TILT } from '../../studio/places/spots';
import type { Frame, Layout, Slab, View } from '../../studio/types';
import { focalOf, SLOTS, windowOf, type Laid, type Photo } from './photos';
import { seat, standing, type Vec } from './planetMath';

// Where the pieces of a photo are on the page, said the way the 3D studio says it.

/** The vertical of the studio, as the camera of an open planet sees it. */
const UPRIGHT: Vec = [0, Math.cos(HOLD.el), Math.sin(HOLD.el)];
/** The ring that a planet rests on: studio/measures.ts. */
const CUP = { radius: 0.5, y: -Math.sqrt(1 - 0.5 ** 2) };
/** The lamp at rest, in degrees around the table and over it: LAMP in studio/lamp.ts. */
const LAMP = { around: -40, height: 45 };
/** The end of the axis over the globe, seen from there: to the right, up and towards the lens, in radii. The model leans
 *  the same in every photo that has it, and its camera hardly moves. */
const TIP: Vec = [0.36, 1.44, 0.47];
/** Where the front of the drawer is in the box of the base, across and down. */
const DRAWER = [0.7, 0.86];
/** px from the left edge where the name of a row may start. */
const INSIDE = 10;

/** Which way the planet of an author stands under the hand. Two authors share the pose of the first one. */
export const poseIn = ({ author, body }: Pick<View, 'author' | 'body'>, turn: number, tilt: number) =>
  standing(poseOf(orbitArena[author].id, body)?.pose ?? [1, 0, 0, 0, 1, 0, 0, 0, 1], turn, tilt, UPRIGHT, body === 'saturn' ? HOLD.lean : null);
function flatOf({ author, other, body }: Pick<View, 'author' | 'other' | 'body'>): number {
  const flat = (who: number) => poseOf(orbitArena[who].id, body)?.flat ?? 1;
  return other === null ? flat(author) : (flat(author) + flat(other)) / 2;
}

/** Corners of the print that is `away` photos from the front one, between the ones that were measured. */
export function slotAt(slots: number[][], away: number): number[] {
  const at = clamp((away + SLOTS) * 2, 0, slots.length - 1);
  const [a, b] = [slots[Math.floor(at)], slots[Math.min(slots.length - 1, Math.floor(at) + 1)]];
  return a.map((n, i) => mix(n, b[i], at % 1));
}

/** Px of the page of a point near the globe, said from its middle in radii: to the right, up and towards the lens. */
function project({ x, y, r }: Frame['globe'], [ex, ey, ez]: number[], [px, py, pz]: Vec) {
  const focal = r * Math.sqrt(ez * ez - 1);
  return { x: x + focal * ((px - ex) / (ez - pz) + ex / ez), y: y - focal * ((py - ey) / (ez - pz) + ey / ez) };
}

export function writeModel(frame: Frame, photo: Photo, { k, x, y }: Laid, view: View, lap: number) {
  const [gx, gy, r] = photo.globe;
  Object.assign(frame.globe, { x: x + k * gx, y: y + k * gy, r: k * r });
  const [rx, ry, rw, rh] = photo.rings;
  Object.assign(frame.rings, { x: x + k * rx, y: y + k * ry, w: k * rw, h: k * rh });
  const out = photo.drawer.map((n, i) => (i % 2 ? y : x) + k * n);
  const [left, top] = [0, 1].map(side => Math.min(...out.filter((_, i) => i % 2 === side)));
  const [right, foot] = [0, 1].map(side => Math.max(...out.filter((_, i) => i % 2 === side)));
  Object.assign(frame.base, { x: left, y: top, w: right - left, h: foot - top });
  Object.assign(frame.drawer, { x: mix(left, right, DRAWER[0]), y: mix(top, foot, DRAWER[1]) });
  Object.assign(frame.axis, project(frame.globe, photo.eye, view.place === 'author' ? [0, 1, 0] : TIP));
  frame.wedge = view.author;
  frame.lap = mod(lap, PHOTOS);
  frame.photo = mod(Math.round(lap), PHOTOS);
  frame.zone = Math.floor(frame.photo / (PHOTOS / 4));
  Object.assign(frame.light, LAMP);
  Object.assign(frame.light.shadow, { x: photo.shadow[0], y: photo.shadow[1] });
  frame.spin.turn = frame.spin.tilt = 0;
  frame.crown = frame.globe.y - frame.globe.r;
  if (photo.slots) {
    const corners = slotAt(photo.slots, 0);
    const [xs, ys] = [corners.filter((_, i) => i % 2 === 0), corners.filter((_, i) => i % 2)];
    Object.assign(frame.front, { x: x + k * Math.min(...xs), y: y + k * Math.min(...ys), w: k * (Math.max(...xs) - Math.min(...xs)), h: k * (Math.max(...ys) - Math.min(...ys)) });
  }
  frame.rows.forEach((row, i) => {
    const ledge = photo.rows?.[i];
    if (!ledge) return void (row.there = 0);
    // The name starts with the row or, where the window cuts it, right inside.
    const seen = (INSIDE - x) / k;
    let at = 0;
    while (at + 9 < ledge.length && ledge[at + 3] < seen) at += 3;
    const t = clamp((seen - ledge[at]) / (ledge[at + 3] - ledge[at]), 0, 1);
    const [ax, ay, top] = [0, 1, 2].map(j => mix(ledge[at + j], ledge[at + 3 + j], t));
    // Its slope is the one of the ledge under the whole of it.
    const [bx, by] = ledge.slice(Math.min(at + 6, ledge.length - 3));
    Object.assign(row, { x: x + k * ax, y: y + k * ay, turn: Math.atan2(by - ay, bx - ax), h: k * (ay - top), there: ay - top > 4 ? 1 : 0 });
    // Its photo in front stands under the one of the elected row.
    const front = (frame.front.x + frame.front.w / 2 - x) / k;
    let near = 0;
    while (near + 6 < ledge.length && ledge[near + 3] < front) near += 3;
    const share = clamp((front - ledge[near]) / (ledge[near + 3] - ledge[near]), 0, 1);
    const [foot, over] = [1, 2].map(j => mix(ledge[near + j], ledge[near + 3 + j], share));
    Object.assign(row.photo, { x: x + k * front, y: y + (k * (foot + over)) / 2 });
  });
}

export function writePlanet(frame: Frame, { at, eye }: Photo, { k, x, y }: Laid, view: View, turn: number, tilt: number) {
  const pose = poseIn(view, turn, tilt);
  const north: Vec = [pose[0][1], pose[1][1], pose[2][1]];
  // A perfect ball stands right in the middle of the studio. A flat planet sits a little lower on its ring.
  frame.globe.x = x + k * at[0];
  frame.globe.y = y + k * (at[1] - seat(flatOf(view), north, UPRIGHT, CUP) * UPRIGHT[1] * at[2]);
  const reach = Math.max(1, ...[view.author, view.other].map(who => (who === null ? 1 : (poseOf(orbitArena[who].id, view.body)?.rings?.outer ?? 1))));
  frame.crown = frame.globe.y - frame.globe.r;
  // The point of the rings that is furthest up in the picture. Where they lean to the visitor the lens has it higher still.
  const open = Math.sqrt(1 - north[1] ** 2);
  if (reach > 1 && open > 0.01) frame.crown = Math.min(frame.crown, project(frame.globe, eye, [0, reach * open, (-reach * north[1] * north[2]) / open]).y);
  frame.spin.turn = Math.round(mod(turn / RAD + 180, 360) - 180);
  frame.spin.tilt = Math.round(tilt / RAD);
}

/* ---------- the large prints ---------- */

export const tallOf = (w: number) => w * TALL;

/** Corners on the page of a print held in front of the camera, a little to the lamp and with its top away. `turn`: in
 *  its own plane, counted as the studio does, to the left. */
export function heldAt(x: number, y: number, w: number, turn: number, { width, height }: { width: number; height: number }): number[] {
  const focal = focalOf(height);
  const [cs, ss, cb, sb, ct, st] = [Math.cos(TILT.side), Math.sin(TILT.side), Math.cos(TILT.back), Math.sin(TILT.back), Math.cos(turn), Math.sin(turn)];
  const h = tallOf(w);
  return [[-1, 1], [1, 1], [1, -1], [-1, -1]].flatMap(([a, b]) => {
    const [px, py] = [(a * w) / 2, (b * h) / 2];
    const [u, v] = [px * ct - py * st, px * st + py * ct];
    const near = focal / (focal - (-u * ss + v * sb * cs));
    return [width / 2 + (x - width / 2 + u * cs + v * sb * ss) * near, height / 2 + (y - height / 2 - v * cb) * near];
  });
}
export const spotOf = (layout: Layout, pair: boolean, index: number) => {
  const { one, two } = spotsIn(windowOf(layout));
  return pair ? two[index] : one;
};
/** px to the right that take a print out of the window. */
export const wayOut = (layout: Layout, pair: boolean, index: number) => {
  const { x, w } = spotOf(layout, pair, index);
  return layout.width - x + w * 0.56;
};

function writeHeld(out: Slab, corners: number[], there: number) {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = corners;
  const [right, left] = [[(x1 + x2) / 2, (y1 + y2) / 2], [(x0 + x3) / 2, (y0 + y3) / 2]];
  Object.assign(out, {
    x: (x0 + x1 + x2 + x3) / 4,
    y: (y0 + y1 + y2 + y3) / 4,
    w: Math.hypot(right[0] - left[0], right[1] - left[1]),
    h: Math.hypot((x0 + x1 - x2 - x3) / 2, (y0 + y1 - y2 - y3) / 2),
    turn: Math.atan2(right[1] - left[1], right[0] - left[0]),
    corners,
    there
  });
}
export function writePrints(frame: Frame, layout: Layout, pair: boolean) {
  frame.prints.forEach((print, k) => {
    const { x, y, w } = spotOf(layout, pair, k);
    writeHeld(print, heldAt(x, y, w, 0, layout), k && !pair ? 0 : 1);
  });
}
