// From the linear light of a project to the screen, as its own last pass does it. `glow`: the light around the point,
// blurred, which every one of them adds back; `exposure`: what the project was using.
const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (from, to, x) => {
  const t = clamp((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const srgb = c => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

export const tones = {
  opus(light, glow) {
    const c = light.map((v, k) => mix(v, glow[k], 0.055) * 0.92);
    const most = Math.max(...c);
    const luminance = c[0] * 0.2627 + c[1] * 0.678 + c[2] * 0.0593;
    return c.map(v => {
      const x = mix(v, most * 0.4 + luminance * 0.6, smooth(1.1, 16, most) * 0.72);
      return srgb(clamp((x * (2.28 * x + 0.03)) / (x * (2.24 * x + 0.6) + 0.125)));
    });
  },
  sonnet(light, glow) {
    let x = light.map((v, k) => v + glow[k] * 6 * 0.011);
    const peak = Math.max(...x);
    if (peak > 1) x = x.map(v => mix(v, peak, smooth(1, 8, peak) * 0.7));
    const curve = v => (v * (0.22 * v + 0.03) + 0.002) / (v * (0.22 * v + 0.3) + 0.06) - 1 / 30;
    const shown = x.map(v => srgb(clamp(curve(v * 2.6) / curve(11.2))));
    const grey = shown[0] * 0.2126 + shown[1] * 0.7152 + shown[2] * 0.0722;
    return shown.map(v => clamp(mix(grey, v, 1.06)));
  },
  astraMax(light, glow, exposure) {
    return light.map((v, k) => {
      // Six blurs, each twice as wide as the one before: half of them are finer than what a map shows.
      const added = 3 * 0.038 * (Math.max(0, glow[k] - 0.18) + Math.max(0, v - 0.18));
      const x = Math.max(0, v + added) * exposure;
      return clamp((x * (2.1 * x + 0.195)) / (x * (1.96 * x + 0.68) + 0.165)) ** 0.48;
    });
  },
  astraPersistent(light, glow, exposure) {
    return light.map((v, k) => {
      const g = glow[k] * 0.246;
      const x = (v + Math.max(0, g * 0.61 - 0.031) + Math.max(0, g - 0.125) * 0.34) * exposure;
      return clamp((x * (2.29 * x + 0.065)) / (x * (2.13 * x + 0.59) + 0.175)) ** 0.454545;
    });
  }
};

const half = bits => {
  const sign = bits & 0x8000 ? -1 : 1;
  const exponent = (bits >> 10) & 31;
  const fraction = bits & 1023;
  if (exponent === 31) return sign * 65504;
  return sign * (exponent === 0 ? fraction * 2 ** -24 : (1 + fraction / 1024) * 2 ** (exponent - 15));
};
const HALF = Float32Array.from({ length: 65536 }, (_, i) => half(i));

/** What seen.flat() sent back, as numbers: four per point. */
export function floats({ width, height, row, data }) {
  const bytes = Buffer.from(data, 'base64');
  const out = new Float32Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let i = 0; i < width * 4; i += 1) out[y * width * 4 + i] = HALF[bytes.readUInt16LE(y * row + i * 2)];
  }
  return { width, height, data: out };
}

/** The light around each point, about 12 degrees wide, on a small grid that closes at the date line. */
function around({ width, height, data }) {
  const W = 64;
  const H = 32;
  const sum = new Float64Array(W * H * 4);
  for (let y = 0; y < height; y += 4) {
    const j = Math.floor((y / height) * H);
    for (let x = 0; x < width; x += 4) {
      const from = (y * width + x) * 4;
      const to = (j * W + Math.floor((x / width) * W)) * 4;
      for (let k = 0; k < 3; k += 1) sum[to + k] += data[from + k];
      sum[to + 3] += 1;
    }
  }
  const cells = Array.from({ length: W * H }, (_, n) => {
    const lon = (((n % W) + 0.5) / W) * 2 * Math.PI;
    const lat = (0.5 - (Math.floor(n / W) + 0.5) / H) * Math.PI;
    return { at: [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)], area: Math.cos(lat) };
  });
  const small = new Float32Array(W * H * 3);
  cells.forEach(({ at }, n) => {
    let weight = 0;
    const total = [0, 0, 0];
    cells.forEach((other, m) => {
      const near = at[0] * other.at[0] + at[1] * other.at[1] + at[2] * other.at[2];
      if (near < 0.8) return;
      const w = Math.exp((near - 1) / 0.03) * other.area;
      weight += w;
      for (let k = 0; k < 3; k += 1) total[k] += (w * sum[m * 4 + k]) / sum[m * 4 + 3];
    });
    for (let k = 0; k < 3; k += 1) small[n * 3 + k] = total[k] / weight;
  });
  const cell = (i, j, k) => small[(clamp(j, 0, H - 1) * W + ((i + W) % W)) * 3 + k];
  return (x, y) => {
    const u = (x / width) * W - 0.5;
    const v = (y / height) * H - 0.5;
    const [i, j] = [Math.floor(u), Math.floor(v)];
    return [0, 1, 2].map(k => mix(mix(cell(i, j, k), cell(i + 1, j, k), u - i), mix(cell(i, j + 1, k), cell(i + 1, j + 1, k), u - i), v - j));
  };
}

/** The map as the screen of the project would show it: 0 to 255, three per point. */
export function develop(map, tone, exposure) {
  const { width, height, data } = map;
  const glow = around(map);
  const out = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const n = y * width + x;
      const shown = tones[tone]([data[n * 4], data[n * 4 + 1], data[n * 4 + 2]], glow(x, y), exposure);
      for (let k = 0; k < 3; k += 1) out[n * 3 + k] = Math.round(clamp(shown[k]) * 255);
    }
  }
  return { data: out, info: { width, height, channels: 3 } };
}

/** The rings: colour seen from the side of the sun, how much they cover, colour from the other side. One row each. */
export function developRings({ width, data }, tone, exposure) {
  const out = Buffer.alloc(width * 9);
  for (let x = 0; x < width; x += 1) {
    const shown = row => {
      const at = (row * width + x) * 4;
      const light = [data[at], data[at + 1], data[at + 2]];
      return tones[tone](light, light, exposure).map(v => Math.round(clamp(v) * 255));
    };
    out.set(shown(0), x * 3);
    out.fill(Math.round(clamp(data[x * 4 + 3]) * 255), (width + x) * 3, (width + x) * 3 + 3);
    out.set(shown(1), (2 * width + x) * 3);
  }
  return { data: out, info: { width, height: 3, channels: 3 } };
}
