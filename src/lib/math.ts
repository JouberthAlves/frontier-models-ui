export const TAU = Math.PI * 2;
export const RAD = Math.PI / 180;

export const mod = (n: number, m: number) => ((n % m) + m) % m;
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export const clamp01 = (n: number) => clamp(n, 0, 1);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 to 1 with soft ends, and nothing outside. */
export const smooth = (t: number) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Critically damped spring, exact solution: settles without bouncing whatever the frame time. */
export interface Spring {
  x: number;
  v: number;
  target: number;
  speed: number;
}
export const spring = (x: number, speed: number): Spring => ({ x, v: 0, target: x, speed });

/** Advances the spring and says whether it still moves. */
export function stepSpring(s: Spring, dt: number): boolean {
  const d = s.x - s.target;
  const c = s.v + s.speed * d;
  const e = Math.exp(-s.speed * dt);
  s.x = s.target + (d + c * dt) * e;
  s.v = (s.v - s.speed * c * dt) * e;
  if (Math.abs(s.x - s.target) < 5e-4 && Math.abs(s.v) < 5e-3) {
    settle(s);
    return false;
  }
  return true;
}

/** Puts the spring on its target, with no movement. */
export function settle(s: Spring) {
  s.x = s.target;
  s.v = 0;
}
