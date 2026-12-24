import type { Shot } from '../shots';
import type { Layout } from '../types';
import type { Kit } from './place';

/** Speed of the picture on its way to another framing. */
const SPEED = 6;

/** The shot of a place that depends on the text of the page: when the text changes the picture goes to its new place without a
 *  blow. `aim`: the shot for a page, and what it depends on besides the page. */
export function createGlide(kit: Kit, aim: (layout: Layout) => Shot, state: () => string = () => '') {
  // In heights of the page, and the size as a power: the same speed in a small picture and in a large one.
  const springs = { x: kit.spring(0, SPEED), y: kit.spring(0, SPEED), scale: kit.spring(0, SPEED), el: kit.spring(0, SPEED) };
  const all = Object.values(springs);
  let to: Shot | null = null;
  let of: { layout: Layout | null; state: string } = { layout: null, state: '' };

  return {
    /** Every frame, before the shot. Says whether there is still a way to go. */
    step(): boolean {
      const { layout } = kit;
      const now = state();
      if (layout !== of.layout || now !== of.state) {
        // A window that changes its size is not a text that changes: the picture stays with its edge.
        const resized = !of.layout || layout.width !== of.layout.width || layout.height !== of.layout.height;
        of = { layout, state: now };
        to = aim(layout);
        const { height } = layout;
        Object.entries({ x: to.x / height, y: to.y / height, scale: Math.log(to.scale / height), el: to.el }).forEach(([key, value]) => {
          const spring = springs[key as keyof typeof springs];
          spring.target = value;
          if (!resized && !kit.reduced()) return;
          spring.x = value;
          spring.v = 0;
        });
      }
      return all.some(({ x, target, v }) => x !== target || v !== 0);
    },
    /** The next frame starts there: nobody saw the way from another place. */
    forget() {
      of = { layout: null, state: '' };
    },
    /** Whoever asks about another page gets the answer for it. */
    shot(layout: Layout): Shot {
      if (!to || layout !== of.layout) return aim(layout);
      const { height } = layout;
      return { ...to, x: springs.x.x * height, y: springs.y.x * height, scale: Math.exp(springs.scale.x) * height, el: springs.el.x };
    }
  };
}
