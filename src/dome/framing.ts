// Every place is described in PIXELS of the screen: where the planet goes, the band, the lower edge of
// the rings. The camera tilt comes out of "I want the rings at this height", and each projected vertex
// is a ray from the camera to the dome. That is why one description fits any window.
import { curveTo } from './band';
import { AXIS, CURB_Y, DOME_RADIUS, GAMES, LOW, NARROW, PHOTO_ASPECT, RIM, TAN_HALF_FOV, TILT_X, TILT_Z, TRACK_ASPECT } from './geometry';
import { clamp, mix, RAD, TAU } from './math';
import type { Anchor, Layout, View } from './types';

/** One framing: camera, projections and lights. Numbers only, so two of them can be mixed. */
export interface Shot {
  camY: number;
  camZ: number;
  pitch: number;
  planetX: number;
  planetY: number;
  planetSize: number;
  planetAlpha: number;
  /** Band of photos: top and bottom at the middle of the screen, how much it lifts and opens to the sides. */
  top: number;
  bottom: number;
  lift: number;
  spread: number;
  /** Height share of each row, the last one being the room for the next game. */
  rows: Float64Array;
  /** Share of a row left dark under it, and share of the height of each photo that shows. */
  gap: number;
  crop: number;
  /** Horizontal centre of the front photo, and how much a pointed row grows. */
  frontX: number;
  grow: number;
  /** House lights, and presence of the archive plates. */
  room: number;
  archive: number;
  trackX: number;
  trackY: number;
  trackW: number;
  trackAlpha: number;
}

export const createShot = (): Shot => ({
  camY: 0, camZ: 0, pitch: 0,
  planetX: 0, planetY: 0, planetSize: 0, planetAlpha: 1,
  top: 0, bottom: 0, lift: 0, spread: 0, rows: new Float64Array(GAMES + 1), gap: 0.16, crop: 1,
  frontX: 0, grow: 0.22, room: 0, archive: 0,
  trackX: 0, trackY: 0, trackW: 0, trackAlpha: 0
});

const NUMBERS = (Object.keys(createShot()) as (keyof Shot)[]).filter(key => key !== 'rows') as Exclude<keyof Shot, 'rows'>[];

export function mixShots(out: Shot, a: Shot, b: Shot, t: number) {
  for (const key of NUMBERS) out[key] = mix(a[key], b[key], t);
  for (let i = 0; i < out.rows.length; i++) out.rows[i] = mix(a.rows[i], b.rows[i], t);
}
export const copyShot = (out: Shot, from: Shot) => mixShots(out, from, from, 1);

/* ---------- camera ---------- */
export const focalOf = (height: number) => height / 2 / TAN_HALF_FOV;

/** Where the descent of the entry ends and the home begins: the visitor's place in the room, behind and a
 *  little above, so the whole maquette shows with water in front of it. `aim`: height the eye looks at. */
export function homeCamera(width: number, height: number) {
  const [distance, angle, aim] = width < height ? [8, 0.13, 0.95] : [6.3, 0.105, 0.72];
  const y = Math.sin(angle) * distance + 0.02;
  const z = Math.cos(angle) * distance;
  return { distance, angle, aim, y, z, pitch: Math.atan2(aim - y, z) };
}

// The camera stays inside the dome, in front of the wall.
const FARTHEST = 8.7;
/** Everyone looks from the same height over the maquette as at home, but the archive: its list comes down
 *  almost to the console, and only from higher up does some of the lit water show under it. */
const ARCHIVE_EYE = 0.3;

const POINTS = 48;
const around = <T>(point: (cos: number, sin: number) => T) => Array.from({ length: POINTS }, (_, i) => point(Math.cos((i / POINTS) * TAU), Math.sin((i / POINTS) * TAU)));
const rimPoints = around((cos, sin) => {
  const z = sin * RIM;
  const lifted = cos * RIM * Math.sin(TILT_Z);
  return { x: cos * RIM * Math.cos(TILT_Z), y: lifted * Math.cos(TILT_X) - z * Math.sin(TILT_X), z: lifted * Math.sin(TILT_X) + z * Math.cos(TILT_X) };
});
/** Tip of the axis, over the globe. */
const tip = { x: -Math.sin(TILT_Z) * AXIS, y: Math.cos(TILT_Z) * Math.cos(TILT_X) * AXIS, z: Math.cos(TILT_Z) * Math.sin(TILT_X) * AXIS };
/** Rim, globe and axis: what may cover something behind the maquette. */
const outline = [...rimPoints, ...around((cos, sin) => ({ x: cos, y: sin, z: 0 })), tip];

/** Tilt that puts the lower edge of the outer ring at `y` px. The lowest point is the one with the
 *  smallest tangent, whatever the tilt. */
function pitchFor(camY: number, camZ: number, y: number, height: number) {
  let lowest = Infinity;
  for (const p of rimPoints) lowest = Math.min(lowest, (p.y - camY) / (camZ - p.z));
  return Math.atan(lowest) - Math.atan((height / 2 - y) / focalOf(height));
}

/** Something the maquette must leave clear: sides and lower edge, in px. */
interface Clear {
  left: number;
  right: number;
  bottom: number;
}
/** How far, in px, the maquette goes over it. */
function overlap({ camY, camZ, pitch }: Shot, { left, right, bottom }: Clear, width: number, height: number) {
  const focal = focalOf(height);
  let most = 0;
  for (const { x, y, z } of outline) {
    const depth = (camZ - z) * Math.cos(pitch) + (y - camY) * Math.sin(pitch);
    const at = width / 2 + (x * focal) / depth;
    const down = height / 2 - (((y - camY) * Math.cos(pitch) - (camZ - z) * Math.sin(pitch)) * focal) / depth;
    if (at > left && at < right) most = Math.max(most, bottom - down);
  }
  return most;
}

/* ---------- band ---------- */
function shareRows(shot: Shot, view: View, narrow: boolean, slot = 0) {
  const total = shot.bottom - shot.top;
  const paged = narrow && view.place !== 'home';
  const first = paged ? view.firstRow : 0;
  const count = paged ? 3 : GAMES;
  shot.rows.fill(0);
  shot.rows.fill((total - (narrow ? 0 : slot)) / count, first, first + count);
  if (!narrow) shot.rows[GAMES] = slot;
}

/** Open rows share the band, the closed ones around them stay thin. Returns the closed ones.
 *  A phone that is short, or that compares, gives all the room to the photos. */
function closedRows(open: number[], narrow: boolean, room: number): number[] {
  if (narrow && (open.length > 1 || room < 440)) return [];
  const middle = clamp(open[0], 1, GAMES - 2);
  return Array.from({ length: GAMES }, (_, i) => i).filter(i => !open.includes(i) && (!narrow || Math.abs(i - middle) <= 1));
}

// The projection of the home belongs to the room, not to the window: seven rows on a ring of wall, each with
// the middle of its photos, and the planet over them, turned to the visitor.
const WALL = { radius: 8.3, top: 2.92, pitch: 0.435, gap: 0.025 };
const CROP = 0.585;
const PLANET = { radius: 2.2, z: -4.2 };

type Camera = ReturnType<typeof homeCamera>;
/** Height in px of a point in front of the camera, `depth` away. */
const heightAt = (camera: Camera, height: number, depth: number, y: number) => height / 2 - focalOf(height) * Math.tan(Math.atan((y - camera.y) / depth) - camera.pitch);

/** Height in px of a point of the wall `side` px away from the middle. */
function wallY(camera: Camera, height: number, side: number, atHeight: number) {
  const a = 1 + (side / focalOf(height)) ** 2;
  const depth = (camera.z + Math.sqrt(camera.z ** 2 - a * (camera.z ** 2 - WALL.radius ** 2))) / a;
  return heightAt(camera, height, depth, atHeight);
}

/** The disc of the planet on screen, x from the middle. */
function planetDisc(camera: Camera, height: number, portrait: boolean) {
  const [x, y] = portrait ? [1.85, 5.6] : [0, 4.75];
  const depth = camera.z - PLANET.z;
  const tilt = Math.atan2(y - 0.2, 4.2 - PLANET.z);
  const [top, bottom] = [1, -1].map(side => heightAt(camera, height, depth - side * PLANET.radius * Math.sin(tilt), y + side * PLANET.radius * Math.cos(tilt)));
  const scale = focalOf(height) / depth;
  return { x: x * scale, y: (top + bottom) / 2, size: (2 * PLANET.radius * scale + bottom - top) / 2 };
}

/* ---------- places ---------- */
/** Fills `shot` with the framing of the place and returns where its floating HTML block goes.
 *  `authorPlate`: the place of the projected author in the archive, once the interface measured it. */
export function frameShot(shot: Shot, view: View, layout: Layout, authorPlate: { x: number; y: number; w: number; h: number } | null): Anchor {
  const { width: W, height: H, header: T } = layout;
  const narrow = W < NARROW;
  const { place } = view;
  const focal = focalOf(H);
  const base = H - layout.console - (narrow ? layout.actions : 0);
  let anchor: Anchor = {};

  Object.assign(shot, {
    planetX: W / 2, planetY: 0, planetSize: 0, planetAlpha: 1,
    lift: 0.015 * H, spread: 0.06, frontX: W / 2, grow: 0.22, gap: 0.16, crop: 1, room: 0, archive: 0,
    trackX: W / 2, trackY: 0, trackW: 0.2 * W, trackAlpha: 0
  });

  const wanted = narrow ? Math.min(0.88 * W, 0.56 * H) : Math.min(0.34 * W, 0.66 * H);
  /** Width of the maquette on screen, from the distance of the camera. */
  let size = wanted;
  let growth = 0;
  const stand = (factor: number, eye = homeCamera(W, H).angle) => {
    shot.camZ = Math.min(FARTHEST, ((2 * RIM * focal) / wanted) * factor);
    shot.camY = shot.camZ * Math.tan(eye);
    size = (2 * RIM * focal) / shot.camZ;
    growth = size - wanted / factor;
  };
  // When the wall stops the camera the maquette comes out bigger: it goes down by what it grew.
  // And it goes further down until it leaves the open photo, or the text, clear.
  const putRings = (y: number, clear?: Clear) => {
    let edge = y + 0.3 * growth;
    shot.pitch = pitchFor(shot.camY, shot.camZ, edge, H);
    for (let i = 0; clear && i < 4; i++) {
      const over = overlap(shot, clear, W, H);
      if (!over) break;
      edge += over + 8;
      shot.pitch = pitchFor(shot.camY, shot.camZ, edge, H);
    }
  };
  /** Strip of closed rows at the foot of the wall. It climbs to the sides, so it gets thinner to pass under
   *  the text that ends at `under`, and goes out when there is no room left. */
  const thinBand = (bottom: number, h: number, under = 0) => {
    if (!narrow) Object.assign(shot, { spread: 0.5, lift: 0.035 * H });
    const room = (bottom - shot.lift - under - 8) / (1 + shot.spread / 2);
    shot.bottom = bottom;
    shot.top = bottom - (room < 0.02 * H ? 0 : Math.min(h, room));
    shareRows(shot, view, narrow);
  };
  // In racing the planet does not vanish: small and high, like a moon, it leads back to space.
  const moon = () => {
    // A phone on its side has the title in one line on top: the planet comes in from the right edge under it.
    if (narrow && H < LOW) Object.assign(shot, { planetSize: 0.3 * H, planetX: 0.99 * W, planetY: 0.32 * H });
    else if (narrow) Object.assign(shot, { planetSize: 0.23 * W, planetX: 0.57 * W, planetY: 0.02 * W });
    else if (place === 'race') {
      const planetSize = Math.min(0.085 * W, 0.2 * H);
      Object.assign(shot, { planetSize, planetX: Math.min(0.82 * W, W - 170 - planetSize / 2), planetY: Math.min(0.28 * planetSize, T + 6 - planetSize / 2) });
    } else {
      // Between the title and the circuits, clear of both.
      const planetSize = Math.min(0.1 * W, 0.22 * H);
      Object.assign(shot, { planetSize, planetX: shot.trackX - shot.trackW / 2 - 0.03 * W - planetSize / 2, planetY: Math.max(0.19 * H, T + planetSize / 2 + 12) });
    }
  };

  if (place === 'home') {
    const camera = homeCamera(W, H);
    shot.camY = camera.y;
    shot.camZ = camera.z;
    shot.pitch = camera.pitch;
    const below = WALL.top - GAMES * WALL.pitch;
    // In a very wide window the wall climbs over the title: there the rows stop under it.
    const edge = Math.max(wallY(camera, H, W / 2, WALL.top), narrow ? 0 : T + 12);
    shot.top = wallY(camera, H, 0, WALL.top);
    shot.bottom = wallY(camera, H, 0, below);
    curveTo(shot, edge, wallY(camera, H, W / 2, below));
    shot.gap = WALL.gap / WALL.pitch;
    shot.crop = CROP;
    shareRows(shot, view, narrow);
    const planet = planetDisc(camera, H, W < H);
    shot.planetX = W / 2 + planet.x;
    shot.planetY = planet.y;
    shot.planetSize = planet.size;
    // The name of the author leans on the curve of the planet, without covering it.
    const angle = 18 * RAD;
    const left = shot.planetX + (shot.planetSize / 2) * Math.cos(angle) + 22;
    // On a phone on its side the interface places it, clear of the language buttons.
    anchor = narrow && (W < H || H < LOW)
      ? { bottom: H - Math.min(shot.top, edge) + 14, maxWidth: 0.36 * W }
      : { left, top: shot.planetY + (shot.planetSize / 2) * Math.sin(angle) - 34, maxWidth: W - left - 28 };
  } else if (place === 'racing') {
    stand(0.925);
    putRings(base + (narrow ? 0.1 : 0.12) * H);
    const h = narrow ? clamp((W > 600 ? 0.44 : 0.38) * (base - T), Math.min(176, 0.42 * (base - T)), (0.54 * W) / TRACK_ASPECT) : Math.min(0.4 * H, (0.32 * W) / TRACK_ASPECT);
    shot.trackAlpha = 1;
    shot.trackW = h * TRACK_ASPECT;
    shot.trackX = narrow ? 14 + shot.trackW / 2 : W / 2;
    shot.trackY = (narrow ? T + 6 : 12) + h / 2;
    shot.top = shot.trackY + h / 2 + 8;
    shot.bottom = base - (narrow ? 0.1 * H : Math.max(0.095 * H, 88)); // over the zones
    shot.grow = narrow ? 0.6 : 1;
    shareRows(shot, view, narrow, 30);
    if (narrow) curveTo(shot, shot.top - 0.055 * H, shot.bottom + 0.01 * H);
    else curveTo(shot, T + 14, shot.bottom + 14);
    moon();
    anchor = narrow ? { left: 28 + shot.trackW, top: T + 16, right: 14 } : { left: shot.trackX + shot.trackW / 2 + 26, top: (W < 1200 ? 0.06 : 0.13) * H };
  } else if (place === 'race') {
    const open = view.other === null ? [view.game] : [view.game, view.other];
    const room = base - T;
    const closed = closedRows(open, narrow, room);
    const thin = narrow ? 34 : room > 480 ? 24 : 10;
    /** Photos lit to each side, from the middle of the front one: comparing, its neighbours show the stretch. */
    const lit = open.length > 1 ? 1.5 : 0.5;
    // On a phone the fixed scenes take the room of the circuit, which only tells where the lap is. So does a low window.
    const noTrack = narrow && (view.scene !== null || room < 240);
    shot.trackAlpha = noTrack ? 0 : 1;
    let h: number;
    if (narrow) {
      // Phone: circuit on top, photo in the middle, the maquette only peeks behind the actions.
      const trackH = noTrack ? 0 : clamp(0.36 * room, 112, 260);
      shot.trackW = trackH * TRACK_ASPECT;
      shot.trackY = T + 6 + trackH / 2;
      shot.top = shot.trackY + trackH / 2 + 10;
      h = Math.min((0.94 * W) / PHOTO_ASPECT, (base - 14 - shot.top - closed.length * thin) / open.length);
      if (noTrack) shot.top += Math.max(0, (base - 14 - shot.top - h * open.length - closed.length * thin) / 2);
    } else {
      // Wide: the front photo goes to the right and the circuit is projected over its dark neighbour.
      shot.top = T + 26;
      h = Math.min((0.62 * W) / PHOTO_ASPECT, 470, (base - 134 - shot.top - closed.length * thin) / open.length);
      const w = h * PHOTO_ASPECT;
      shot.trackW = Math.min(h * TRACK_ASPECT * 0.97, 0.3 * W);
      shot.frontX = W - clamp((W - shot.trackW - w) * 0.3, 16, 0.13 * W) - w / 2;
      const dark = shot.frontX - w * lit;
      if (open.length > 1) shot.trackW = Math.min(shot.trackW, dark - 200);
      shot.trackX = clamp(232 + shot.trackW / 2, dark / 2, dark - 14 - shot.trackW / 2); // right of the row label
    }
    shot.bottom = shot.top + h * open.length + closed.length * thin;
    shot.rows.fill(0);
    for (const i of closed) shot.rows[i] = thin;
    for (const i of open) shot.rows[i] = h;
    shot.lift = 0.01 * H;
    shot.spread = 0.04;
    moon();
    const middleOf = (game: number) => {
      let y = shot.top + h / 2;
      for (let i = 0; i < game; i++) y += shot.rows[i];
      return y;
    };
    if (!narrow) shot.trackY = middleOf(view.game) + (open.length > 1 ? 14 : 0); // a low row: clear of its label
    stand(0.8625);
    const w = h * PHOTO_ASPECT;
    putRings(base + (narrow ? 0.19 : 0.14) * H, { left: shot.frontX - w * lit, right: shot.frontX + w * lit, bottom: middleOf(Math.max(...open)) + h / 2 });
  } else if (place === 'orbitarium') {
    thinBand(base - (narrow ? 0.03 : 0.04) * H, 0.1 * H, narrow ? 0 : T + 18 + layout.authors);
    stand(0.8875);
    if (narrow) {
      shot.planetSize = Math.min(0.74 * W, Math.max(clamp(base - T - layout.authors - 40, 50, 150), base - T - layout.authors - 0.27 * size - 28));
      shot.planetY = T + 10 + shot.planetSize / 2;
      const top = shot.planetY + shot.planetSize / 2 + 12;
      anchor = { top };
      putRings(base + 0.04 * H, { left: 0, right: W, bottom: top + layout.authors });
    } else {
      const foot = shot.top - 14;
      shot.planetSize = Math.min(0.5 * W, foot - 22);
      shot.planetX = 0.57 * W;
      shot.planetY = foot - shot.planetSize / 2;
      anchor = { top: T + 18 };
      putRings(base + 0.06 * H);
    }
  } else if (place === 'author') {
    stand(1.075);
    putRings(base + (narrow ? 0.1 : 0.14) * H);
    thinBand(base - 6, 0.05 * H);
    if (narrow) {
      shot.planetSize = Math.min(1.1 * W, base - T - 20);
      shot.planetY = T + 8 + shot.planetSize / 2;
    } else {
      shot.planetX = 0.62 * W;
      shot.planetSize = Math.min(1.14 * H, 2 * (shot.planetX - (W < 1200 ? 300 : 400)));
      shot.planetY = 0.46 * H;
    }
  } else if (place === 'prompts') {
    stand(1.125);
    shot.planetSize = (narrow ? 0.42 : 0.24) * W;
    shot.planetX = (narrow ? 0.95 : 0.87) * W;
    shot.planetY = narrow ? 0.06 * H : Math.max(0.24 * H, 80 + shot.planetSize / 2); // under the language
    const top = T + (narrow ? 14 : 22);
    const { x, w, h } = layout.prompt;
    anchor = { top };
    thinBand(base - 6, 0.05 * H, top + h);
    // When only the tip of the axis would show, the maquette stays out.
    putRings(base + 0.15 * H, { left: x, right: x + w, bottom: top + h > base - 0.1 * H ? base : top + h });
  } else {
    stand(1.2, ARCHIVE_EYE);
    const foot = narrow ? Math.max(0.05 * H, 0.228 * size) : 0.1 * H;
    anchor = { top: T + 8, bottom: H - base + foot };
    putRings(base + 0.13 * H, { left: 0, right: W, bottom: base - foot });
    thinBand(base, 0);
    Object.assign(shot, { room: 1, archive: 1, planetAlpha: 0 });
    // The projected planet shrinks into the place of its author among the projects.
    if (authorPlate) {
      shot.planetX = authorPlate.x + authorPlate.w / 2;
      shot.planetY = authorPlate.y + authorPlate.h / 2;
      shot.planetSize = authorPlate.w;
    }
  }
  return anchor;
}

/** Ray from the camera of a shot, through a pixel, to the inside of the dome. */
export class Caster {
  private y = 0;
  private z = 0;
  private cos = 1;
  private sin = 0;
  private focal = 1;
  private halfW = 0;
  private halfH = 0;

  aim(shot: Pick<Shot, 'camY' | 'camZ' | 'pitch'>, width: number, height: number) {
    this.y = shot.camY;
    this.z = shot.camZ;
    this.cos = Math.cos(shot.pitch);
    this.sin = Math.sin(shot.pitch);
    this.focal = focalOf(height);
    this.halfW = width / 2;
    this.halfH = height / 2;
  }

  /** Writes the hit of pixel (x, y) at `out[i]`. Light that would pass the foot of the wall lies over the water. */
  cast(x: number, y: number, out: Float32Array, i: number, radius = DOME_RADIUS * 0.985) {
    const dx = (x - this.halfW) / this.focal;
    const dy = (this.halfH - y) / this.focal;
    const n = 1 / Math.sqrt(dx * dx + dy * dy + 1);
    const vx = dx * n;
    const vy = (dy * this.cos + this.sin) * n;
    const vz = (dy * this.sin - this.cos) * n;
    const b = this.y * vy + this.z * vz;
    let d = Math.sqrt(b * b - this.y * this.y - this.z * this.z + radius * radius) - b;
    if (vy < 0) d = Math.min(d, (CURB_Y + 0.01 - this.y) / vy);
    out[i] = vx * d;
    out[i + 1] = this.y + vy * d;
    out[i + 2] = this.z + vz * d;
  }
}
