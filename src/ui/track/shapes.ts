import { arenaTracks } from '../../data/tracks';
import { mod } from '../../lib/math';

export type Point = [x: number, y: number];
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The drawing in metres: all the circuits at the same scale. */
export const FIELD = { w: 1380, h: 1190 };

export interface Shape {
  /** Where each point is along the lap, 0 to 1. */
  u: number[];
  box: Box;
  /** Middle of its widest part. */
  heart: Point;
  /** 1 when the race runs clockwise, as the points do, and -1 when it runs the other way. */
  turn: number;
  points: Point[];
}

export const pathOf = (points: Point[]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;

export function boxOf(points: Point[]): Box {
  const xs = points.map(point => point[0]);
  const ys = points.map(point => point[1]);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** Distance to the outline, negative outside of it. */
function depthAt(x: number, y: number, points: Point[]): number {
  let inside = false;
  let least = Infinity;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[j];
    const [bx, by] = points[i];
    if (ay > y !== by > y && x < ((ax - bx) * (y - by)) / (ay - by) + bx) inside = !inside;
    least = Math.min(least, (x - bx) ** 2 + (y - by) ** 2);
  }
  return inside ? Math.sqrt(least) : -1;
}

/** Middle of the widest part of the shape: where the subject of the photo goes. */
function heartOf(points: Point[], { x, y, w, h }: Box): Point {
  const STEPS = 28;
  let best: Point = [x + w / 2, y + h / 2];
  let most = -Infinity;
  for (let i = 1; i < STEPS; i++) {
    for (let j = 1; j < STEPS; j++) {
      const spot: Point = [x + (w * i) / STEPS, y + (h * j) / STEPS];
      const depth = depthAt(...spot, points);
      if (depth > most) [most, best] = [depth, spot];
    }
  }
  return best;
}

/** Circuits centred on the drawing and all drawn clockwise, so a shape does not twist into another. */
export const shapes: Shape[] = arenaTracks.map(({ p, u }) => {
  const { x, y, w, h } = boxOf(p.map(([px, pz]): Point => [px, pz]));
  const points = p.map(([px, pz]): Point => [px - x + (FIELD.w - w) / 2, pz - y + (FIELD.h - h) / 2]);
  const area = points.reduce((sum, [ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length];
    return sum + ax * by - bx * ay;
  }, 0);
  const box = boxOf(points);
  return { u, box, heart: heartOf(points, box), turn: area > 0 ? 1 : -1, points: area > 0 ? points : points.reverse() };
});

/** The list of `goal` starts at the point that leaves both shapes closest: the change from `form` stays short. */
export function align(goal: Point[], form: Point[]): { points: Point[]; shift: number } {
  const n = goal.length;
  let least = Infinity;
  let shift = 0;
  if (form.length) {
    for (let s = 0; s < n; s += 2) {
      let sum = 0;
      for (let j = 0; j < n; j += 6) {
        const [x, y] = goal[(j + s) % n];
        sum += (x - form[j][0]) ** 2 + (y - form[j][1]) ** 2;
      }
      if (sum < least) [least, shift] = [sum, s];
    }
  }
  return { points: goal.map((_, j) => goal[(j + shift) % n]), shift };
}

/** Point at a fractional index of a closed line. */
export function pointAt(line: Point[], index: number): Point {
  const w = mod(index, line.length);
  const a = Math.floor(w);
  const [x, y] = line[a];
  const [nx, ny] = line[(a + 1) % line.length];
  return [x + (nx - x) * (w - a), y + (ny - y) * (w - a)];
}
