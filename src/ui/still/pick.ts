import type { Target } from '../../studio/types';
import type { Photo } from './photos';

/** A point inside a polygon: x and y of each corner. */
export function inside(polygon: number[], x: number, y: number): boolean {
  let within = false;
  for (let i = 0, j = polygon.length - 2; i < polygon.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [polygon[i], polygon[i + 1], polygon[j], polygon[j + 1]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) within = !within;
  }
  return within;
}

/** The row of the stands under a point: the last one is the closest to the visitor. */
function rowAt(rows: number[][], x: number, y: number): number {
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    for (let k = 0; k + 3 < row.length; k += 3) {
      const [x0, y0, top0, x1, y1, top1] = row.slice(k, k + 6);
      if (x < x0 || x >= x1) continue;
      const t = (x - x0) / (x1 - x0);
      if (y < y0 + (y1 - y0) * t && y > top0 + (top1 - top0) * t) return i;
    }
  }
  return -1;
}

/** What a photo shows under one of its px: the same answer as `at` in studio/pick.ts. `wedge`: the one in front. */
export function pickIn({ globe, eye, plane, radii, rows, drawer }: Photo, x: number, y: number, wedge: number, open: boolean): Target {
  const row = rows ? rowAt(rows, x, y) : -1;
  if (row >= 0) return { kind: 'ring', index: row };
  const [gx, gy, r] = globe;
  const [ex, ey, ez] = eye;
  const focal = r * Math.sqrt(ez * ez - 1);
  const [dx, dy] = [(x - gx) / focal - ex / ez, (gy - y) / focal - ey / ez];
  const long = dx * dx + dy * dy + 1;
  const along = (ez - dx * ex - dy * ey) / long;
  const past = 1 - (ex * ex + ey * ey + ez * ez - along * along * long);
  const ball = past > 0 ? along - Math.sqrt(past / long) : Infinity;
  const [nx, ny, nz, high] = plane;
  const ring = (high - ex * nx - ey * ny - ez * nz) / (dx * nx + dy * ny - nz);
  if (ring > 0 && ring < ball && !rows) {
    const out = Math.hypot(ex + ring * dx - high * nx, ey + ring * dy - high * ny, ez - ring - high * nz);
    const index = radii.findIndex((edge, i) => i % 2 === 1 && out < edge + 0.02 && out > radii[i - 1] - 0.02);
    if (index > 0) return { kind: 'ring', index: (index - 1) / 2 };
  }
  if (ball < Infinity) return open ? { kind: 'planet' } : { kind: 'wedge', index: wedge };
  return inside(drawer, x, y) ? { kind: 'drawer' } : { kind: 'table' };
}
