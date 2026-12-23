/** Lean of the rings on screen at the start, in radians. */
export const LEAN = 0.24;

/** The leaning ellipse that a box was drawn around: its two diameters. */
export function ellipseIn({ w, h }: { w: number; h: number }): [number, number] {
  const [c, s] = [Math.cos(LEAN) ** 2, Math.sin(LEAN) ** 2];
  const long = Math.sqrt(Math.max(0, w * w * c - h * h * s) / (c - s));
  const short = Math.sqrt(Math.max(0, h * h * c - w * w * s) / (c - s));
  return [long, short];
}
