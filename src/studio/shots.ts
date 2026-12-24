import { Vector3 } from 'three';
import { clamp01, mix } from '../lib/math';
import { clearWords, type Move, type Outline } from './clear';
import type { Layout, Rect } from './types';

/** A long lens, as in the photo of a product: degrees from the bottom of the page to the top. */
export const FOV = 26;
/** Of the lens, in px of the page: px = focal * size / distance. */
export const focalOf = (height: number) => height / 2 / Math.tan((FOV * Math.PI) / 360);

/** A shot: from where the camera looks at a point of the studio, where on the page that point falls, and how large. */
export interface Shot {
  /** Azimuth and elevation, in radians. */
  az: number;
  el: number;
  /** Point of the studio that is placed. */
  target: Vector3;
  /** Where it goes on the page, in px. */
  x: number;
  y: number;
  /** px per unit of the studio, at that point. */
  scale: number;
}

/** px that the free window always has to each side. Never the whole page instead: the model would stand under the text. */
const LEAST = 80;
/** The free window of the page. */
export function windowOf({ width, height, free }: Pick<Layout, 'width' | 'height' | 'free'>): Rect {
  const [w, h] = [Math.max(LEAST, free.w), Math.max(LEAST, free.h)];
  return { x: Math.max(0, Math.min(free.x, width - w)), y: Math.max(0, Math.min(free.y, height - h)), w, h };
}

/** What has to fit in the free window, in units of the studio around the target, as seen by the camera. */
export interface Subject {
  width: number;
  height: number;
  /** Place of the target inside that box, 0 to 1. */
  x: number;
  y: number;
}
export const box = (width: number, height: number, x = 0.5, y = 0.5): Subject => ({ width, height, x, y });

export interface Stance {
  az: number;
  el: number;
  target: [number, number, number];
  wide: Subject;
  /** In a narrow window beside the text. */
  beside?: Subject;
  /** In a standing window over the text. */
  tall: Subject;
}

/** Shapes of the free window, width over height, between which a narrow box turns into the wide one. */
const TURNS = { beside: [0.8, 1.1], tall: [0.86, 1.2] } as const;

const blend = (a: Subject, b: Subject, t: number): Subject => ({
  width: mix(a.width, b.width, t),
  height: mix(a.height, b.height, t),
  x: mix(a.x, b.x, t),
  y: mix(a.y, b.y, t)
});

/** The simple way to a shot: a direction, the point that matters and the box around it. */
export function shotOf(stance: Stance, layout: Layout, free = windowOf(layout)): Shot {
  const by = free.x > 0.08 * layout.width ? 'beside' : 'tall';
  const [from, to] = TURNS[by];
  const subject = blend(stance[by] ?? stance.wide, stance.wide, clamp01((free.w / free.h - from) / (to - from)));
  return {
    az: stance.az,
    el: stance.el,
    target: new Vector3(...stance.target),
    x: free.x + subject.x * free.w,
    y: free.y + subject.y * free.h,
    scale: Math.min(free.w / subject.width, free.h / subject.height)
  };
}

/** Unit vectors of a camera: to the right of the picture, up in it, and back to the lens. */
export function axesOf(az: number, el: number) {
  const back = new Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
  const right = new Vector3(Math.cos(az), 0, -Math.sin(az));
  return { back, right, up: new Vector3().crossVectors(back, right) };
}

/** The exact way: the closest shot from a direction in which all the points fall inside a rectangle of the page. The
 *  camera only slides, so nothing is tilted by where the rectangle is. */
export function fitShot(points: Vector3[], az: number, el: number, into: Rect, { width, height }: Layout, target = new Vector3()): Shot {
  const { back, right, up } = axesOf(az, el);
  const focal = focalOf(height);
  const slopes = { x: [(into.x - width / 2) / focal, (into.x + into.w - width / 2) / focal], y: [(height / 2 - into.y - into.h) / focal, (height / 2 - into.y) / focal] };
  const at = new Vector3();
  /** Along one axis of the picture: how far the lens has to be, and where it stands at a distance. */
  const along = (axis: Vector3, [low, high]: number[]) => {
    let [least, most] = [Infinity, -Infinity];
    for (const point of points) {
      const [side, deep] = [at.subVectors(point, target).dot(axis), at.dot(back)];
      least = Math.min(least, side + low * deep);
      most = Math.max(most, side + high * deep);
    }
    return { distance: (most - least) / (high - low), middle: (d: number) => (least - low * d + most - high * d) / 2 };
  };
  const [across, upright] = [along(right, slopes.x), along(up, slopes.y)];
  const distance = Math.max(across.distance, upright.distance, 1);
  return {
    az,
    el,
    target: target.clone(),
    x: width / 2 - (across.middle(distance) / distance) * focal,
    y: height / 2 + (upright.middle(distance) / distance) * focal,
    scale: focal / distance
  };
}

/** Where a camera that shows a shot stands: for what a place puts in front of its own camera, wherever the camera is
 *  now. `at`: the point of the studio behind a px of the page, at a depth from the lens, as in `camera.at`. */
export function standOf(shot: Shot, { width, height }: { width: number; height: number }) {
  const { back, right, up } = axesOf(shot.az, Math.min(Math.PI / 2, shot.el));
  const focal = focalOf(height);
  const distance = focal / shot.scale;
  const at = (x: number, y: number, depth: number, out: Vector3) =>
    out
      .copy(shot.target)
      .addScaledVector(back, distance - depth)
      .addScaledVector(right, ((x - width / 2) * depth - (shot.x - width / 2) * distance) / focal)
      .addScaledVector(up, ((height / 2 - y) * depth - (height / 2 - shot.y) * distance) / focal);
  return { back, right, up, focal, distance, eye: at(width / 2, height / 2, 0, new Vector3()), at };
}

/** Where a shot puts points of the studio on the page, one after the other: x, y, x, y... */
function seenIn({ az, el, target, x, y, scale }: Shot, { width, height }: { width: number; height: number }, points: Vector3[]): Outline {
  const { back, right, up } = axesOf(az, el);
  const focal = focalOf(height);
  const distance = focal / scale;
  const [across, above, way] = [(x - width / 2) * distance, (height / 2 - y) * distance, new Vector3()];
  return points.flatMap(point => {
    const depth = Math.max(0.1, distance - way.subVectors(point, target).dot(back));
    return [width / 2 + (focal * way.dot(right) + across) / depth, height / 2 - (focal * way.dot(up) + above) / depth];
  });
}
/** The points on the outline of a cloud of them, in the order they go around it as a shot shows them. */
export function hullOf(shot: Shot, page: { width: number; height: number }, points: Vector3[]): Vector3[] {
  const line = seenIn(shot, page, points);
  const seen = points.map((point, i) => ({ point, x: line[2 * i], y: line[2 * i + 1] })).sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (from: typeof seen) => {
    const out: typeof seen = [];
    for (const p of from) {
      for (; out.length > 1; out.pop()) {
        const [a, b] = out.slice(-2);
        if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 0) break;
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(seen), ...half(seen.reverse())].map(({ point }) => point);
}

/** Every other number, from the first or from the second. */
const every = (line: Outline, from: 0 | 1) => line.filter((_, i) => i % 2 === from);

/** What was found for the words of a page: a place asks on every frame. */
const found = new WeakMap<Rect[], Map<string, Move>>();

/** The same shot, moved as little as it takes for no word of the page to lie on the model. `dark`: closed convex lines
 *  around its dark pieces. `kept`: points that stay in the window, and out of the text beside the model. */
export function clearShot(shot: Shot, layout: Layout, dark: Vector3[][], kept: Vector3[]): Shot {
  const { width, height, words } = layout;
  const free = windowOf(layout);
  const moved = ({ x, y, k }: Move): Shot => ({ ...shot, x: shot.x + x, y: shot.y + y, scale: shot.scale * k });
  const answers = found.get(words) ?? new Map<string, Move>();
  found.set(words, answers);
  const asked = [shot.el, shot.x, shot.y, shot.scale, free.y, width, height].join();
  const move =
    answers.get(asked) ??
    clearWords({
      dark: dark.map(points => (move: Move) => seenIn(moved(move), layout, points)),
      kept(move) {
        const line = seenIn(moved(move), layout, kept);
        const [xs, ys] = [every(line, 0), every(line, 1)];
        const [x, y] = [Math.min(...xs), Math.min(...ys)];
        return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
      },
      room: { x: free.x, y: free.y, w: width - free.x, h: height - free.y },
      words,
      height
    });
  answers.set(asked, move);
  return moved(move);
}

/** Points around the axis of the model, to fit in a shot. */
export const circle = (r: number, y: number, count = 24): Vector3[] =>
  Array.from({ length: count }, (_, k) => new Vector3(r * Math.sin((k / count) * Math.PI * 2), y, r * Math.cos((k / count) * Math.PI * 2)));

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
