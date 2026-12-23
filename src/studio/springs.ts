import { settle, spring, stepSpring, type Spring } from '../lib/math';

/** Every weight of the studio that follows a target: made here, moved here. Whoever makes one only sets its target and
 *  reads where it is. All critically damped: nothing bounces, and nothing stops short. */
export function createSprings() {
  const springs = new Set<Spring>();
  return {
    make(x: number, speed: number): Spring {
      const s = spring(x, speed);
      springs.add(s);
      return s;
    },
    /** Moves them all and says whether one still moves. */
    step(dt: number): boolean {
      let moving = false;
      for (const s of springs) if (s.x !== s.target || s.v) moving = stepSpring(s, dt) || moving;
      return moving;
    },
    /** Nothing travels: the next frame shows everything in its place. */
    settle() {
      springs.forEach(settle);
    }
  };
}
export type Springs = ReturnType<typeof createSprings>;
