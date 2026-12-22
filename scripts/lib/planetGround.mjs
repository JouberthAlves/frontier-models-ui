// The ground of a turning body at full size, once the light of the screen is known: its colour and, where it has
// craters, its slopes.

import { blur, clamp, fill, lean, locate, mean, mixed, planes } from './planetGrid.mjs';
import { project } from './planetShape.mjs';

const STEP = 0.03; // of a slope, to see how the light changes with it
const STILL = 0.05; // how much brightness a slope has to explain before it is believed
const BROAD = 40; // texels; a slope that goes on for longer than this is an error of the light

/** A slope that nothing around it shares is a step of the search that went astray. */
function calm(plane, width) {
  const height = plane.length / width;
  const from = Float32Array.from(plane);
  const near = new Float32Array(9);
  for (let y = 1; y < height - 1; y++)
    for (let x = 0; x < width; x++) {
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) near[n++] = from[(y + dy) * width + ((x + dx + width) % width)];
      const middle = near.sort()[4];
      if (Math.abs(plane[y * width + x] - middle) > 0.1) plane[y * width + x] = middle;
    }
}

/** Takes away what is wider than any crater. */
function level(plane, width) {
  const part = 8;
  const size = width / part;
  const cell = i => Math.floor(i / width / part) * size + Math.floor((i % width) / part);
  const coarse = new Float32Array(size * size);
  const weight = new Float32Array(size * size);
  for (let i = 0; i < plane.length; i++) {
    coarse[cell(i)] += plane[i];
    weight[cell(i)]++;
  }
  blur(coarse, size, BROAD / part);
  blur(weight, size, BROAD / part);
  for (let i = 0; i < plane.length; i++) plane[i] -= coarse[cell(i)] / weight[cell(i)];
}

/** Calls visit(texel, view, colour, weight, frame) for every frame that sees each point of the map, `parts` times
 *  per texel (1 or 4). view: what project() says, and the longitude. */
function walk(frames, shape, width, sharp, parts, visit) {
  const height = width / 2;
  const view = new Float64Array(8);
  const colour = new Float64Array(3);
  for (const frame of frames) {
    const { data } = frame;
    const down = frame.width * 3;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        for (let part = 0; part < parts; part++) {
          const lat = (0.5 - (y + (parts === 1 ? 0.5 : part < 2 ? 0.25 : 0.75)) / height) * Math.PI;
          const lon = ((x + (parts === 1 ? 0.5 : part % 2 ? 0.75 : 0.25)) / width - 0.5) * 2 * Math.PI;
          const across = Math.cos(lat);
          project(view, frame.R, shape.distance, shape.flat, across * Math.sin(lon), Math.sin(lat), across * Math.cos(lon));
          if (view[0] < 0.06) continue;
          view[6] = lon;
          const px = clamp(shape.cx + view[1] * shape.r - 0.5, 0, frame.width - 1.001);
          const py = clamp(shape.cy - view[2] * shape.r - 0.5, 0, frame.height - 1.001);
          const i = Math.floor(px);
          const j = Math.floor(py);
          const a = px - i;
          const b = py - j;
          const at = (j * frame.width + i) * 3;
          for (let k = 0; k < 3; k++) colour[k] = (data[at + k] * (1 - a) + data[at + 3 + k] * a) * (1 - b) + (data[at + down + k] * (1 - a) + data[at + down + 3 + k] * a) * b;
          visit(y * width + x, view, colour, view[0] ** sharp * (frame.weight ?? 1), frame);
        }
  }
}

/**
 * Relief: how much the ground rises to the east and to the north. A crater is bright or dark by where the sun is,
 * so one map cannot hold it. The light is already known for every normal: here the normal of each point is the one
 * that explains its brightness in all the frames.
 */
export function fitRelief(frames, shape, { L, S, grid, width, passes = 3 }) {
  const size = (width * width) / 2;
  const east = new Float32Array(size);
  const north = new Float32Array(size);
  const light = mean(L);
  const haze = mean(S);
  const n = new Float64Array(3);
  const cell = new Float64Array(3);
  for (let pass = 0; pass < passes; pass++) {
    const sums = planes(10, size);
    const lit = (view, R, e, s) => {
      lean(n, view, R, e, s);
      locate(cell, n[0], n[1], n[2], shape, grid);
      return mixed(light, grid, cell);
    };
    walk(frames, shape, width, 1.5, 1, (t, view, colour, w, frame) => {
      const e = east[t];
      const s = north[t];
      const R = frame.R;
      const g0 = lit(view, R, e, s);
      const g1 = (lit(view, R, e + STEP, s) - lit(view, R, e - STEP, s)) / (2 * STEP);
      const g2 = (lit(view, R, e, s + STEP) - lit(view, R, e, s - STEP)) / (2 * STEP);
      locate(cell, view[3], view[4], view[5], shape, grid);
      const value = (colour[0] + colour[1] + colour[2]) / 3 - mixed(haze, grid, cell);
      sums[0][t] += w * g0 * g0;
      sums[1][t] += w * g0 * g1;
      sums[2][t] += w * g0 * g2;
      sums[3][t] += w * g1 * g1;
      sums[4][t] += w * g1 * g2;
      sums[5][t] += w * g2 * g2;
      sums[6][t] += w * g0 * value;
      sums[7][t] += w * g1 * value;
      sums[8][t] += w * g2 * value;
      sums[9][t] += w;
    });
    for (let t = 0; t < size; t++) {
      const still = sums[9][t] * STILL;
      const a = sums[0][t] + 1e-9;
      const b = sums[1][t];
      const c = sums[2][t];
      const d = sums[3][t] + still;
      const e = sums[4][t];
      const f = sums[5][t] + still;
      // take the brightness out, two unknowns are left
      const p = d - (b * b) / a;
      const q = e - (b * c) / a;
      const r = f - (c * c) / a;
      const u = sums[7][t] - (b * sums[6][t]) / a;
      const v = sums[8][t] - (c * sums[6][t]) / a;
      const det = p * r - q * q;
      if (!(det > 1e-12)) continue;
      const de = (r * u - q * v) / det;
      const dn = (p * v - q * u) / det;
      const own = Math.max(0.02, (sums[6][t] - b * de - c * dn) / a);
      east[t] = clamp(east[t] + clamp(de / own, -0.25, 0.25), -0.8, 0.8);
      north[t] = clamp(north[t] + clamp(dn / own, -0.25, 0.25), -0.8, 0.8);
    }
    calm(east, width);
    calm(north, width);
  }
  for (const plane of [east, north]) level(plane, width);
  return { east, north };
}

/** The surface at full size, straight from the frames, with the light already known. */
export function fitSurface(frames, shape, { L, G, S, grid, width, secondAt = null, relief = null, sharp = 3 }) {
  const size = (width * width) / 2;
  const top = planes(3, size);
  const low = planes(3, size);
  const n = new Float64Array(3);
  const here = new Float64Array(3);
  const there = new Float64Array(3);
  const grey = relief && mean(L);
  walk(frames, shape, width, sharp, 4, (t, view, colour, w0, frame) => {
    locate(here, view[3], view[4], view[5], shape, grid);
    let slope = 0;
    if (relief) {
      lean(n, view, frame.R, relief.east[t], relief.north[t]);
      locate(there, n[0], n[1], n[2], shape, grid);
      slope = mixed(grey, grid, there) - mixed(grey, grid, here);
    }
    for (let k = 0; k < 3; k++) {
      const value = colour[k];
      const open = secondAt ? 1 - Math.min(0.98, secondAt[t] * mixed(G[k], grid, here)) : 1;
      const light = Math.max(0, mixed(L[k], grid, here) + slope) * open;
      const w = w0 * (value > 0.99 ? 0.05 : 1);
      top[k][t] += w * light * (value - 1 + open - mixed(S[k], grid, here) * open);
      low[k][t] += w * light * light;
    }
  });
  let blind = 0;
  const A = planes(3, size);
  for (let k = 0; k < 3; k++) {
    const known = new Uint8Array(size);
    for (let t = 0; t < size; t++) {
      if (low[k][t] > 1e-4) {
        known[t] = 1;
        A[k][t] = clamp(top[k][t] / low[k][t], 0, 1);
      } else blind++;
    }
    fill([A[k]], known, width, width / 2, true);
  }
  return { A, blind: blind / (3 * size) };
}
