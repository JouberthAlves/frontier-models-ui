import { mod } from './math';

/** Photos of a lap, the same in every game. */
export const PHOTOS = 40;

const forward = (from: number, to: number) => mod(to - from, 1);

/** Ring position (0 to 40, lined up by zone) → fraction of the lap in this circuit. */
export function fractionAt(stops: number[], photo: number): number {
  const w = mod(photo, PHOTOS);
  const a = Math.floor(w);
  const from = stops[a];
  return mod(from + forward(from, stops[(a + 1) % PHOTOS]) * (w - a), 1);
}

/** Fraction of the lap → ring position, the inverse of `fractionAt`. */
export function photoAt(stops: number[], fraction: number): number {
  for (let a = 0; a < PHOTOS; a++) {
    const from = stops[a];
    const step = forward(from, stops[(a + 1) % PHOTOS]);
    const passed = forward(from, fraction);
    if (passed < step) return a + passed / step;
  }
  return 0;
}
