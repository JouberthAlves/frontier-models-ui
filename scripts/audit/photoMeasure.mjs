// How a photo in the picture differs from its file: scripts/audit/photos.mjs.
import sharp from 'sharp';

const LINEAR = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
const linear = v => LINEAR[Math.max(0, Math.min(255, Math.round(v)))];
const cube = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
/** sRGB, 0 to 255, to CIELAB. */
export function lab(red, green, blue) {
  const [r, g, b] = [linear(red), linear(green), linear(blue)];
  const x = cube((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505);
  const y = cube(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = cube((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const round = (v, n = 2) => Number(v.toFixed(n));
const mean = list => list.reduce((sum, v) => sum + v, 0) / Math.max(1, list.length);
const middle = list => Float32Array.from(list).sort()[list.length >> 1] ?? 0;
const spread = list => {
  const m = mean(list);
  return Math.sqrt(mean(list.map(v => (v - m) ** 2)));
};

const files = new Map();
async function pixels(file, { crop: [x, y, w, h], width, height }) {
  const key = `${file} ${[x, y, w, h].map(v => v.toFixed(4))} ${width} ${height}`;
  if (!files.has(key)) {
    const { width: W, height: H } = await sharp(file).metadata();
    const box = { left: Math.max(0, Math.round(x * W)), top: Math.max(0, Math.round(y * H)) };
    const part = { ...box, width: Math.min(W - box.left, Math.round(w * W)), height: Math.min(H - box.top, Math.round(h * H)) };
    files.set(key, await sharp(file).extract(part).resize(width, height, { fit: 'fill', kernel: 'lanczos3' }).removeAlpha().raw().toBuffer());
    if (files.size > 60) files.delete(files.keys().next().value);
  }
  return files.get(key);
}

/** Mean step of lightness from a px to the next: what blur takes away. */
function steps(light, there, w, h) {
  let [sum, n] = [0, 0];
  for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
    const k = j * w + i;
    if (!there[k] || !there[k + 1] || !there[k + w]) continue;
    sum += (light[k + 1] - light[k]) ** 2 + (light[k + w] - light[k]) ** 2;
    n++;
  }
  return Math.sqrt(sum / Math.max(1, n));
}

/** `light`, `median`: of the photo over those of the file. `worst`: the same in the darkest of its 4 × 3 parts. `cast`:
 *  how far its greys went, in a* and b*. `veil`: how much lighter its blacks are where a reflection lies over them.
 *  `burnt`: share of it that turned plain white and is not in the file. */
export async function compare({ w, h, px, crop }, file) {
  const seen = Buffer.from(px, 'base64');
  const own = await pixels(file, { crop, width: w, height: h });
  const n = w * h;
  const [there, a, b] = [new Uint8Array(n), new Float32Array(n), new Float32Array(n)];
  const [mine, its, greys, all] = [[], [], [], []];
  const parts = Array.from({ length: 12 }, () => [0, 0, 0, 0, 0]);
  let burnt = 0;
  for (let k = 0; k < n; k++) {
    if (!seen[k * 4 + 3]) continue;
    const [L, A, B] = lab(seen[k * 4], seen[k * 4 + 1], seen[k * 4 + 2]);
    const [L0, A0, B0] = lab(own[k * 3], own[k * 3 + 1], own[k * 3 + 2]);
    there[k] = 1;
    a[k] = L;
    b[k] = L0;
    mine.push(L);
    its.push(L0);
    all.push([A - A0, B - B0]);
    if (Math.hypot(A0, B0) < 7 && L0 > 25) greys.push([A - A0, B - B0]);
    const part = parts[Math.floor(((k / w) | 0) / (h / 3)) * 4 + Math.floor((k % w) / (w / 4))];
    part[0] += L;
    part[1] += L0;
    part[2]++;
    if (L > 97 && L0 < 93) burnt++;
    if (L0 < 25) {
      part[3] += L - L0;
      part[4]++;
    }
  }
  const grey = greys.length > mine.length * 0.03 ? greys : all;
  const [contrast, contrast0] = [spread(mine), spread(its)];
  const sharpness = steps(a, there, w, h) / Math.max(contrast, 1) / (steps(b, there, w, h) / Math.max(contrast0, 1));
  return {
    L: round(mean(mine), 1), L0: round(mean(its), 1), light: round(mean(mine) / mean(its)), median: round(middle(mine) / Math.max(1, middle(its))),
    contrast: round(contrast / contrast0), cast: [round(mean(grey.map(([x]) => x)), 1), round(mean(grey.map(([, y]) => y)), 1)],
    sharp: round(sharpness), worst: round(Math.min(...parts.filter(([, , many]) => many > n / 60).map(([L, L0]) => L / Math.max(L0, 1)))),
    veil: round(Math.max(0, ...parts.filter(([, , , , many]) => many > n / 100).map(([, , , more, many]) => more / many)), 1),
    burnt: round(burnt / mine.length)
  };
}

/** The cream of a margin: the middle one of its colours, and the darkest L*. Cream is 92, 0.7, 5. */
export function creamOf(colours) {
  if (!colours.length) return null;
  const all = colours.map(([r, g, b]) => lab(r, g, b));
  return { L: round(middle(all.map(([L]) => L)), 1), a: round(middle(all.map(([, a]) => a)), 1), b: round(middle(all.map(([, , b]) => b)), 1), least: round(Math.min(...all.map(([L]) => L)), 1) };
}

/** A globe against its maps. `light`: over the whole face of it; `heart`: over the middle of the face, where the visitor
 *  looks. `dark`: share of the face where a colour that is no black on the map came out as one. */
export async function ballAgainst({ px, each, r }, maps, { wedge = false } = {}) {
  const buffer = Buffer.from(px, 'base64');
  const data = new Float32Array(buffer.buffer, buffer.byteOffset, buffer.length / 4);
  const [W, H] = [1024, 512];
  const own = await Promise.all(maps.map(file => pixels(file, { crop: [0, 0, 1, 1], width: W, height: H })));
  const [mine, its, near, near0, casts] = [[], [], [], [], []];
  let [dark, lost, n, white] = [0, 0, 0, 0];
  for (let i = 0; i < data.length; i += each) {
    const [u, v, red, green, blue, rim, side, x, y] = data.subarray(i, i + each);
    const k = (Math.min(H - 1, Math.floor(v * H)) * W + (Math.floor(u * W) + W) % W) * 3;
    const map = own[side] ?? own[0];
    const [L, A, B] = lab(red, green, blue);
    const [L0, A0, B0] = lab(map[k], map[k + 1], map[k + 2]);
    // The last px before the edge of the ball are never seen as anything.
    if (rim < 0.2) continue;
    n++;
    mine.push(L);
    its.push(L0);
    casts.push([A - A0, B - B0]);
    if (L0 > 25 && L < 15) dark++;
    if (L < L0 * 0.5) lost++;
    if (L > 96) white++;
    if (Math.hypot(x, y) * 1.12 < (wedge ? 0.45 : 0.6)) {
      near.push(L);
      near0.push(L0);
    }
  }
  return {
    L: round(mean(mine), 1), L0: round(mean(its), 1), light: round(mean(mine) / mean(its)), heart: round(mean(near) / mean(near0)), contrast: round(spread(mine) / spread(its)),
    dark: round(dark / n), half: round(lost / n), white: round(white / n, 3), mean: [round(mean(casts.map(([a]) => a)), 1), round(mean(casts.map(([, b]) => b)), 1)], wide: Math.round(2 * r / 1.12)
  };
}
