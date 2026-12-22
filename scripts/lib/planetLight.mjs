// Splits the frames of one turning body into what turns with it and what stays on the screen:
//   base = A(q) * L(v) + S(v)          colour = base + B(q) * G(v) * (1 - base)          in display space, 0..1
// A: surface. L: light. S: what is added everywhere (haze, atmosphere). B * G, optional: what shines only on
// some ground (glint on the sea, lit cities); as a screen, so a white cloud under it does not burn.
// Alternating least squares: with the light known every point of the surface is a small linear problem over the
// frames, and the other way round.

import { blur, clamp, fill, planes, solve3 } from './planetGrid.mjs';
import { trace } from './planetShape.mjs';

const LOW = 1024; // width of the surface while the light is being found
const ROUNDS = 14;
const WIDE = 6; // cells
const LEAN = 0.04;

/** One entry per small block of pixels of every frame: which point of the map, which cell of the light, its colour. */
function collect(frames, shape, grid) {
  const step = Math.max(1, Math.round(shape.r / 225));
  const most = frames.reduce((n, f) => n + Math.ceil(f.width / step) * Math.ceil(f.height / step), 0);
  const list = { n: 0, texel: new Int32Array(most), cell: new Int32Array(most), facing: new Float32Array(most), colour: planes(3, most) };
  const sky = { n: new Float32Array(grid * grid), sum: planes(3, grid * grid) };
  const out = new Float64Array(8);
  for (const frame of frames) {
    for (let y = 0; y + step <= frame.height; y += step)
      for (let x = 0; x + step <= frame.width; x += step) {
        trace(out, frame.R, shape.distance, shape.flat, (x + step / 2 - shape.cx) / shape.r, (shape.cy - y - step / 2) / shape.r);
        const cx = Math.floor((out[4] * shape.fill * 0.5 + 0.5) * grid);
        const cy = Math.floor((0.5 - out[5] * shape.fill * 0.5) * grid);
        if (cx < 0 || cy < 0 || cx >= grid || cy >= grid) continue;
        const cell = cy * grid + cx;
        const c = [0, 0, 0];
        for (let j = 0; j < step; j++) for (let i = 0; i < step; i++) for (let k = 0; k < 3; k++) c[k] += frame.data[((y + j) * frame.width + x + i) * 3 + k];
        for (let k = 0; k < 3; k++) c[k] /= step * step;
        if (!out[0]) {
          if (Math.hypot(out[4], out[5]) < 1 + (step + 1) / 2 / shape.r) continue;
          sky.n[cell]++;
          for (let k = 0; k < 3; k++) sky.sum[k][cell] += c[k];
          continue;
        }
        if (out[6] < 0.1) continue; // part of it may be sky
        const tx = Math.floor((0.5 + Math.atan2(out[1], out[3]) / (2 * Math.PI)) * LOW) % LOW;
        const ty = Math.min(LOW / 2 - 1, Math.floor((0.5 - Math.asin(clamp(out[2], -1, 1)) / Math.PI) * (LOW / 2)));
        list.texel[list.n] = ty * LOW + tx;
        list.cell[list.n] = cell;
        list.facing[list.n] = out[6];
        for (let k = 0; k < 3; k++) list.colour[k][list.n] = c[k];
        list.n++;
      }
  }
  return { list, sky };
}

/**
 * frames: [{ width, height, data: Float32Array rgb 0..1 as published, R }], shape: { distance, flat, cx, cy, r, fill }.
 * white: the light of the project has no colour of its own: one strength for the three, found by all of them together.
 * Without it, ground with an odd colour (the desert among the seas) leaves its stain in the light.
 * second: null, or (q, A) => how much of the second term this ground takes, when the project itself tells it.
 */
export function fitLight(frames, shape, { grid, second = null, haze = 0.02, smooth = 1.1, white: even = false }) {
  const { list, sky } = collect(frames, shape, grid);
  const cells = grid * grid;
  const texels = (LOW * LOW) / 2;
  const A = planes(3, texels);
  const L = planes(3, cells);
  const G = planes(3, cells);
  const S = planes(3, cells);
  const B = second ? Float32Array.from({ length: texels }, (_, i) => second((i % LOW) + 0.5, Math.floor(i / LOW) + 0.5, LOW)) : null;
  const seen = new Uint8Array(cells);
  const scratch = new Float32Array(cells);
  const x = new Float64Array(3);
  const count = new Float32Array(cells);
  for (let i = 0; i < list.n; i++) count[list.cell[i]]++;
  for (let c = 0; c < cells; c++) seen[c] = count[c] > 0 ? 1 : 0;
  // first guess: the mean of all the turns, where the surface averages out
  const plain = new Float32Array(cells);
  const shiny = new Float32Array(cells);
  for (let i = 0; i < list.n; i++) {
    const b = B ? B[list.texel[i]] : 0;
    plain[list.cell[i]] += (1 - b) ** 2 + 0.01;
    shiny[list.cell[i]] += b * b;
  }
  for (let k = 0; k < 3; k++) {
    const bright = new Float32Array(cells);
    for (let i = 0; i < list.n; i++) {
      const c = list.cell[i];
      const b = B ? B[list.texel[i]] : 0;
      const value = list.colour[k][i];
      L[k][c] += (value * ((1 - b) ** 2 + 0.01)) / plain[c];
      if (b) bright[c] += (value * b * b) / shiny[c];
    }
    if (!B) continue;
    // the shine starts as what the shiny ground has over its usual share of the light. Starting from none, the
    // light itself takes the shape of the glint and never gives it back
    const share = c => bright[c] / Math.max(0.02, L[k][c]);
    const usual = Float32Array.from(seen.keys().filter(c => seen[c] && shiny[c] > 1), share).sort();
    const own = usual[Math.floor(usual.length * 0.4)] ?? 0;
    for (let c = 0; c < cells; c++) if (seen[c]) G[k][c] = clamp((bright[c] - own * L[k][c]) / Math.max(0.05, 1 - own * L[k][c]), 0, 0.98);
  }
  const sure = even && planes(3, cells);
  for (let round = 0; round < ROUNDS; round++) {
    for (let k = 0; k < 3; k++) {
      const top = new Float32Array(texels);
      const low = new Float32Array(texels);
      for (let i = 0; i < list.n; i++) {
        const t = list.texel[i];
        const c = list.cell[i];
        const value = list.colour[k][i];
        const w = list.facing[i] ** 2 * (value > 0.99 ? 0.05 : 1); // a burnt pixel only says "at least this"
        const open = B ? 1 - Math.min(0.98, B[t] * G[k][c]) : 1;
        const light = L[k][c] * open;
        top[t] += w * light * (value - 1 + open - S[k][c] * open);
        low[t] += w * light * light;
      }
      const known = new Uint8Array(texels);
      for (let t = 0; t < texels; t++) if (low[t] > 1e-6) (known[t] = 1), (A[k][t] = clamp(top[t] / low[t], 0, 1.5));
      fill([A[k]], known, LOW, LOW / 2, true);
      const sums = planes(B ? 8 : 4, cells);
      for (let i = 0; i < list.n; i++) {
        const c = list.cell[i];
        const a = A[k][list.texel[i]];
        const value = list.colour[k][i];
        sums[0][c] += a * a;
        sums[1][c] += a;
        sums[2][c] += a * value;
        sums[3][c] += value;
        if (!B) continue;
        const b = B[list.texel[i]] * (1 - Math.min(1, a * L[k][c] + S[k][c]));
        sums[4][c] += b * b;
        sums[5][c] += a * b;
        sums[6][c] += b;
        sums[7][c] += b * value;
      }
      const n = Float32Array.from(count);
      for (const plane of [...sums, n]) {
        // a cell that saw little variety of ground leans on a wider neighbourhood
        const wide = Float32Array.from(plane);
        blur(wide, grid, WIDE, scratch);
        blur(plane, grid, smooth, scratch);
        const share = LEAN * (smooth / WIDE) ** 2;
        for (let c = 0; c < cells; c++) plane[c] += share * wide[c];
      }
      for (let c = 0; c < cells; c++) {
        if (!seen[c]) continue;
        // haze has to earn its place: on an even planet light and haze look the same, and then it is light
        const own = n[c] * (1 + haze);
        if (B) {
          solve3(x, 3, sums[0][c], sums[5][c], sums[1][c], sums[4][c] + n[c] * 0.0005, sums[6][c], own, sums[2][c], sums[7][c], sums[3][c]);
          G[k][c] = x[1];
          S[k][c] = x[2];
        } else {
          solve3(x, 2, sums[0][c], sums[1][c], 0, own, 0, 0, sums[2][c], sums[3][c], 0);
          S[k][c] = x[1];
        }
        L[k][c] = x[0];
        if (even) sure[k][c] = Math.max(1e-9, sums[0][c] - sums[1][c] ** 2 / own) / n[c];
      }
      // the light is white where it is strongest, so A keeps the colours of the project
      const values = Float32Array.from(L[k].filter((_, c) => seen[c])).sort();
      const white = values[Math.floor(values.length * 0.9)] || 1;
      for (let c = 0; c < cells; c++) L[k][c] /= white;
      for (let t = 0; t < texels; t++) A[k][t] *= white;
    }
    if (!even) continue;
    for (let c = 0; c < cells; c++) {
      const one = (sure[0][c] * L[0][c] + sure[1][c] * L[1][c] + sure[2][c] * L[2][c]) / (sure[0][c] + sure[1][c] + sure[2][c]);
      for (let k = 0; k < 3 && seen[c]; k++) L[k][c] = one;
    }
  }
  for (let k = 0; k < 3; k++) {
    // no ground brighter than the file can hold: what is over goes to the light, which has room up to 2
    const over = Float32Array.from(A[k]).sort()[Math.floor(texels * 0.998)] / 0.98;
    if (over > 1) L[k].forEach((_, c) => (L[k][c] *= over));
  }
  return { L, G, S, second: !!second, seen, sky };
}
