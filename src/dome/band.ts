import { GAMES, PHOTO_ASPECT } from './geometry';
import type { Shot } from './framing';

// The band of photos: distance along it (s, in px from the middle) ↔ x on screen. Photos widen to the
// sides as much as the band opens in height, to stay 16:9.
const ROW_GAP = 4;
const widen = (shot: Shot) => (shot.spread / 3) * (1 + shot.spread / 3) ** 2;

export const alongToX = (s: number, width: number, shot: Shot) => width / 2 + s * (1 + widen(shot) * ((2 * s) / width) ** 2);

export function xToAlong(x: number, width: number, shot: Shot): number {
  const goal = x - width / 2;
  const c = (widen(shot) * 4) / (width * width);
  let s = goal;
  for (let i = 0; i < 8; i++) s -= (s + c * s * s * s - goal) / (1 + 3 * c * s * s);
  return s;
}

/** The band goes around the room: it climbs and grows to the sides. */
export function curveY(y: number, x: number, width: number, shot: Shot): number {
  const q = ((2 * x) / width - 1) ** 2;
  return y + ((y - (shot.top + shot.bottom) / 2) * shot.spread - shot.lift) * q;
}
export function uncurveY(y: number, x: number, width: number, shot: Shot): number {
  const q = ((2 * x) / width - 1) ** 2;
  return (y + shot.lift * q + ((shot.top + shot.bottom) / 2) * shot.spread * q) / (1 + shot.spread * q);
}

/** Chooses the curve by the heights the band must reach at the edge of the screen. */
export function curveTo(shot: Shot, top: number, bottom: number) {
  shot.spread = (bottom - top) / (shot.bottom - shot.top) - 1;
  shot.lift = (shot.top + shot.bottom - top - bottom) / 2;
}

export interface Row {
  y: number;
  h: number;
  /** Width of one photo. */
  w: number;
  /** Share of the height of the photo that shows. */
  crop: number;
}

/** Rows stacked from the top of the band, a pointed row taking room from the others. */
export function layRows(rows: Row[], shot: Shot, grow: { x: number }[]) {
  let sum = 0;
  for (let i = 0; i < rows.length; i++) sum += rowShare(shot, grow, i);
  const scale = sum ? (shot.bottom - shot.top) / sum : 0;
  let y = shot.top;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const full = rowShare(shot, grow, i) * scale;
    row.y = y;
    row.h = Math.max(0, full - Math.min(ROW_GAP, full * shot.gap));
    row.crop = i < GAMES ? shot.crop : 1;
    row.w = (row.h * PHOTO_ASPECT) / row.crop;
    y += full;
  }
}
const rowShare = (shot: Shot, grow: { x: number }[], i: number) => shot.rows[i] * (1 + shot.grow * grow[i].x);
