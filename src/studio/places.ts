import { Vector3 } from 'three';
import { clamp01, mix } from '../lib/math';
import type { Place } from '../state/store';
import type { Layout, Rect } from './types';

/** A shot: from where the camera looks at a point of the model, where on the page that point falls, and how large. */
export interface Shot {
  /** Azimuth and elevation, in radians. */
  az: number;
  el: number;
  /** Point of the model that is placed. */
  target: Vector3;
  /** Where it goes on the page, in px. */
  x: number;
  y: number;
  /** px per unit of the model, at that point. */
  scale: number;
}

/** What has to fit in the free window, in units of the model around the target, as seen by the camera. */
interface Subject {
  width: number;
  height: number;
  /** Place of the target inside that box, 0 to 1. */
  x: number;
  y: number;
}

interface Stance {
  az: number;
  el: number;
  target: [number, number, number];
  wide: Subject;
  /** In a narrow window beside the text: a little more may leave by the right, never by the left. */
  beside?: Subject;
  /** In a standing window over the text: the rings may leave by both sides. */
  tall: Subject;
}

/** Shapes of the free window, width over height, between which a narrow box turns into the wide one. */
const TURNS = { beside: [0.8, 1.1], tall: [0.86, 1.2] } as const;

/**
 * One line per place. To add a place: choose the direction of the camera, the point that matters and the box around
 * it, all in units of the globe; `shotOf` does the rest in any window. The pose of the pieces is in `rig.ts`.
 *
 * The box of the start is measured on the mockup (2000 x 1125, globe of 243 px centred on 1405, 465): it goes from
 * the right edge of the title to the right edge of the window, which cuts the rings.
 */
const STANCES: Record<Place, Stance> = {
  home: {
    az: -0.3,
    el: 0.36,
    target: [0, 0, 0],
    wide: { width: 5.79, height: 4.63, x: 0.577, y: 0.413 },
    beside: { width: 5.2, height: 4.63, x: 0.642, y: 0.413 },
    tall: { width: 4.2, height: 4.35, x: 0.506, y: 0.38 }
  },
  // Provisional: the camera of these places belongs to whoever builds them.
  racing: { az: 0, el: 0.3, target: [0, -0.2, 0], wide: box(6.4, 4.4), tall: box(4.6, 4.2) },
  race: { az: 0, el: 0.3, target: [0, -0.2, 0], wide: box(6.4, 4.4), tall: box(4.6, 4.2) },
  orbitarium: { az: -0.2, el: 0.32, target: [0, 0, 0], wide: box(3.4, 2.7), tall: box(2.7, 2.7) },
  author: { az: -0.2, el: 0.28, target: [0, 0, 0], wide: box(2.9, 2.5), tall: box(2.5, 2.5) },
  prompts: { az: -0.12, el: 0.42, target: [0, -1.9, 0.6], wide: box(3.8, 2.6), tall: box(3, 2.6) },
  archive: { az: 0, el: 1.22, target: [0, -1.6, 0], wide: box(8.6, 6.8), tall: box(6.6, 7) }
};
function box(width: number, height: number, x = 0.5, y = 0.5): Subject {
  return { width, height, x, y };
}

const blend = (a: Subject, b: Subject, t: number): Subject => ({
  width: mix(a.width, b.width, t),
  height: mix(a.height, b.height, t),
  x: mix(a.x, b.x, t),
  y: mix(a.y, b.y, t)
});

/** The free window of the page. A page that did not measure yet gives none: then all of it. */
const windowOf = ({ width, height, free }: Layout): Rect => (free.w > 80 && free.h > 80 ? free : { x: 0, y: 0, w: width, h: height });

export function shotOf(place: Place, layout: Layout): Shot {
  const stance = STANCES[place];
  const free = windowOf(layout);
  const by = free.x > 0.08 * layout.width ? 'beside' : 'tall';
  const [from, to] = TURNS[by];
  const subject = blend(stance[by] ?? stance.wide, stance.wide, clamp01((free.w / free.h - from) / (to - from)));
  const scale = Math.min(free.w / subject.width, free.h / subject.height);
  return {
    az: stance.az,
    el: stance.el,
    target: new Vector3(...stance.target),
    x: free.x + subject.x * free.w,
    y: free.y + subject.y * free.h,
    scale
  };
}

/** The entry starts exactly above the model, with all the rings in the picture. It stands where the title leaves room:
 *  the name is landing at that moment, and ink over the dark rings would not read. */
export function shotFromAbove(layout: Layout): Shot {
  const { x, y, w, h } = windowOf(layout);
  return { az: 0, el: Math.PI / 2, target: new Vector3(), x: x + w / 2, y: y + h / 2, scale: Math.min(w, h, layout.height * 0.94) / 6.3 };
}

export function mixShots(a: Shot, b: Shot, t: number): Shot {
  return {
    az: mix(a.az, b.az, t),
    el: mix(a.el, b.el, t),
    target: a.target.clone().lerp(b.target, t),
    x: mix(a.x, b.x, t),
    y: mix(a.y, b.y, t),
    // Same speed of approach along the way: the size changes by ratio.
    scale: a.scale * (b.scale / a.scale) ** t
  };
}
