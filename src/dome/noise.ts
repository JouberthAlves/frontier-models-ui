import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping } from 'three';

const SIDE = 256;

/** Noise that repeats without a seam, for the grain of the stone and the broken light. */
export function createNoise(): DataTexture {
  const height = new Float32Array(SIDE * SIDE);
  let cells = 6;
  let strength = 0.5;
  for (let octave = 0; octave < 5; octave++) {
    const values = Float32Array.from({ length: cells * cells }, (_, i) => {
      const s = Math.sin(i * 127.1 + octave * 311.7) * 43758.5;
      return s - Math.floor(s);
    });
    for (let y = 0; y < SIDE; y++) {
      for (let x = 0; x < SIDE; x++) {
        const fx = (x / SIDE) * cells;
        const fy = (y / SIDE) * cells;
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const x1 = (x0 + 1) % cells;
        const y1 = (y0 + 1) % cells;
        const a = smooth(fx - x0);
        const b = smooth(fy - y0);
        const top = values[y0 * cells + x0] * (1 - a) + values[y0 * cells + x1] * a;
        const bottom = values[y1 * cells + x0] * (1 - a) + values[y1 * cells + x1] * a;
        height[y * SIDE + x] += strength * (top * (1 - b) + bottom * b);
      }
    }
    cells *= 2;
    strength *= 0.5;
  }
  const texture = new DataTexture(Uint8Array.from(height, value => value * 255), SIDE, SIDE, RedFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
const smooth = (t: number) => t * t * (3 - 2 * t);
