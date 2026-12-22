// Small tools of the planet maps: grids of numbers, and the light of the screen read by the normal of the ground.

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const planes = (n, size) => Array.from({ length: n }, () => new Float32Array(size));
export const mean = list => Float32Array.from(list[0], (v, c) => (v + list[1][c] + list[2][c]) / 3);

/** Least squares in up to three unknowns that cannot be negative. m: upper triangle of the normal equations. */
export function solve3(out, n, m00, m01, m02, m11, m12, m22, r0, r1, r2) {
  let on0 = m00 > 1e-12;
  let on1 = n > 1 && m11 > 1e-12;
  let on2 = n > 2 && m22 > 1e-12;
  for (;;) {
    const a00 = on0 ? m00 : 1;
    const a11 = on1 ? m11 : 1;
    const a22 = on2 ? m22 : 1;
    const a01 = on0 && on1 ? m01 : 0;
    const a02 = on0 && on2 ? m02 : 0;
    const a12 = on1 && on2 ? m12 : 0;
    const b0 = on0 ? r0 : 0;
    const b1 = on1 ? r1 : 0;
    const b2 = on2 ? r2 : 0;
    const c00 = a11 * a22 - a12 * a12;
    const c01 = a02 * a12 - a01 * a22;
    const c02 = a01 * a12 - a02 * a11;
    const det = a00 * c00 + a01 * c01 + a02 * c02;
    if (Math.abs(det) < 1e-18) {
      // two unknowns say the same thing here: the last one goes
      if (on2) on2 = false;
      else if (on1) on1 = false;
      else return void (out[0] = out[1] = out[2] = 0);
      continue;
    }
    const x0 = (c00 * b0 + c01 * b1 + c02 * b2) / det;
    const x1 = (c01 * b0 + (a00 * a22 - a02 * a02) * b1 + (a01 * a02 - a00 * a12) * b2) / det;
    const x2 = (c02 * b0 + (a01 * a02 - a00 * a12) * b1 + (a00 * a11 - a01 * a01) * b2) / det;
    const low = Math.min(x0, x1, x2);
    if (low >= 0) {
      out[0] = x0;
      out[1] = x1;
      out[2] = x2;
      return;
    }
    if (low === x2) on2 = false;
    else if (low === x1) on1 = false;
    else on0 = false;
  }
}

/** Gaussian blur of a square grid, in place. */
export function blur(grid, size, sigma, scratch = new Float32Array(size * size)) {
  const reach = Math.ceil(sigma * 3);
  const kernel = Float32Array.from({ length: reach + 1 }, (_, i) => Math.exp((-i * i) / (2 * sigma * sigma)));
  for (const [step, line] of [[1, size], [size, 1]]) {
    for (let row = 0; row < size; row++)
      for (let i = 0; i < size; i++) {
        let sum = 0;
        for (let k = -reach; k <= reach; k++) if (i + k >= 0 && i + k < size) sum += kernel[Math.abs(k)] * grid[row * line + (i + k) * step];
        scratch[row * line + i * step] = sum;
      }
    grid.set(scratch);
  }
}

/** Fills the cells nobody measured from their neighbours, ring by ring. wrap: the grid is a map of the globe. */
export function fill(planes, seen, width, height, wrap) {
  let open = [];
  for (let i = 0; i < seen.length; i++) if (!seen[i]) open.push(i);
  while (open.length) {
    const next = [];
    const done = [];
    for (const i of open) {
      const x = i % width;
      const y = Math.floor(i / width);
      const sum = new Float64Array(planes.length);
      let n = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const yy = y + dy;
          const xx = wrap ? (x + dx + width) % width : x + dx;
          if (yy < 0 || yy >= height || xx < 0 || xx >= width || !seen[yy * width + xx]) continue;
          planes.forEach((plane, p) => (sum[p] += plane[yy * width + xx]));
          n++;
        }
      if (n) done.push([i, sum.map(v => v / n)]);
      else next.push(i);
    }
    if (!done.length) return;
    for (const [i, values] of done) {
      seen[i] = 1;
      planes.forEach((plane, p) => (plane[i] = values[p]));
    }
    open = next;
  }
}

/** Finds the cell of the light for a normal, no nearer to the limb than one cell: across it the cells mean something
 *  else. Fills out with [index, a, b] for mixed(). Called some hundred million times: nothing is allocated. */
export function locate(out, nx, ny, nz, shape, grid) {
  const flat = Math.max(1e-9, Math.sqrt(nx * nx + ny * ny));
  const near = shape.reach / (shape.distance - nz);
  const rim = 1 - 2 / (grid * shape.fill);
  const scale = (nz * shape.distance < 1 || flat * near > rim ? rim / flat : near) * shape.fill * 0.5;
  const x = clamp((nx * scale + 0.5) * grid - 0.5, 0, grid - 1.001);
  const y = clamp((0.5 - ny * scale) * grid - 0.5, 0, grid - 1.001);
  const i = Math.floor(x);
  const j = Math.floor(y);
  out[0] = j * grid + i;
  out[1] = x - i;
  out[2] = y - j;
}

export function mixed(plane, grid, cell) {
  const at = cell[0];
  const a = cell[1];
  return (plane[at] * (1 - a) + plane[at + 1] * a) * (1 - cell[2]) + (plane[at + grid] * (1 - a) + plane[at + grid + 1] * a) * cell[2];
}

/** Tilts the normal n of the view by the slopes of the ground: n - east * e - north * s, not yet of length 1. */
export function lean(out, view, R, slopeEast, slopeNorth) {
  const sin = Math.sin(view[6]);
  const cos = Math.cos(view[6]);
  const ex = R[0] * cos - R[2] * sin;
  const ey = R[3] * cos - R[5] * sin;
  const ez = R[6] * cos - R[8] * sin;
  const nx = view[3];
  const ny = view[4];
  const nz = view[5];
  out[0] = nx - ex * slopeEast - (ny * ez - nz * ey) * slopeNorth;
  out[1] = ny - ey * slopeEast - (nz * ex - nx * ez) * slopeNorth;
  out[2] = nz - ez * slopeEast - (nx * ey - ny * ex) * slopeNorth;
  const size = Math.hypot(out[0], out[1], out[2]);
  out[0] /= size;
  out[1] /= size;
  out[2] /= size;
}
