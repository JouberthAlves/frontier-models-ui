import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';

const SIZE = 256;

/** Repeatable numbers: the table has the same grain on every visit, and in every print. */
function numbers(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth noise that repeats without a seam, `cells` to a side. */
function layer(cells: number, random: () => number): Float32Array {
  const grid = Float32Array.from({ length: cells * cells }, random);
  const out = new Float32Array(SIZE * SIZE);
  const fade = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < SIZE; y++) {
    const v = (y / SIZE) * cells;
    const row = Math.floor(v);
    const fy = fade(v - row);
    for (let x = 0; x < SIZE; x++) {
      const u = (x / SIZE) * cells;
      const column = Math.floor(u);
      const fx = fade(u - column);
      const at = (i: number, j: number) => grid[((row + j) % cells) * cells + ((column + i) % cells)];
      out[y * SIZE + x] = (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
    }
  }
  return out;
}

function sum(parts: [cells: number, weight: number][], random: () => number): Float32Array {
  const total = new Float32Array(SIZE * SIZE);
  for (const [cells, weight] of parts) {
    const values = layer(cells, random);
    for (let i = 0; i < total.length; i++) total[i] += (values[i] - 0.5) * weight;
  }
  return total;
}

/** The grain of everything: slopes across and along in red and green, height in blue, broad stains in alpha. */
export function grainTexture(anisotropy: number): DataTexture {
  const random = numbers(11);
  const height = sum([[23, 0.5], [47, 0.75], [89, 0.8], [128, 0.7]], random);
  const stains = sum([[3, 1], [7, 0.6], [13, 0.4]], random);
  const data = new Uint8Array(SIZE * SIZE * 4);
  const byte = (n: number) => Math.max(0, Math.min(255, Math.round(127.5 + n * 127.5)));
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      const across = height[y * SIZE + ((x + 1) % SIZE)] - height[y * SIZE + ((x + SIZE - 1) % SIZE)];
      const along = height[((y + 1) % SIZE) * SIZE + x] - height[((y + SIZE - 1) % SIZE) * SIZE + x];
      data.set([byte(-across * 1.1), byte(-along * 1.1), byte(height[i] * 1.2), byte(stains[i] * 1.4)], i * 4);
    }
  }
  const texture = new DataTexture(data, SIZE, SIZE, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}
