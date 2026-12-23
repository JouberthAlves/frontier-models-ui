import { olderRuns, promptKeys } from '../../data/archive';
import type { HintName } from '../../i18n/guide';
import { clamp, RAD } from '../../lib/math';
import { prefersPortrait } from '../../lib/motion';
import type { Place, State } from '../../state/store';
import type { Frame, Piece, Rect, StudioEvent } from '../../studio/types';
import { wordsIn } from '../useStage';
import { circleAt, isSeen, outlineOf, ovalIn, pileOf, ringsOf, type Aim, type Mark, type Point } from './room';

// The hints of every place, in the order they are said. How to add one: _spec/lugares.md, "O guia".

/** What the visitor did, in the words of whoever saw it. */
export type Sign =
  | { by: 'drop'; piece: Piece }
  | { by: 'studio'; event: StudioEvent }
  /** A key on something that has the focus. */
  | { by: 'key'; key: string; on: Element }
  /** A control of the page was pressed. */
  | { by: 'press'; on: Element }
  /** The store changed: a place, a choice. */
  | { by: 'page'; now: State; was: State };

export interface Hint {
  name: HintName;
  /** Needs a model that moves: the photos of the still version do not. */
  live?: true;
  /** What the mark beside the piece shows. `point`: only a line, to something that already says what it is. */
  gesture: 'drag' | 'click' | 'point';
  /** The control that stands for the piece: with the focus on it the words tell the keys. */
  handle?: string;
  /** Where the piece is now, or null while it is out of sight. A hint of a control reads the page, so this is asked again
   *  only when the page changes; one of a piece (`follows`) is asked on every frame. */
  aim(frame: Frame): Aim | null;
  follows?: true;
  /** The gesture was made. */
  done(sign: Sign): boolean;
}

/** One hundredth of the width of the composition, as `--u` in base.css. */
const unit = () => Math.min(window.innerWidth / 100, window.innerHeight / 54);
/** Length of an arrow on the table, and half of the paper marks on a piece. */
export const arrowLength = () => clamp(3.7 * unit(), 46, 100);
export const dotSize = () => clamp(0.62 * unit(), 10, 17);

const inWindow = ({ x, y }: Point) => x > 16 && y > 16 && x < window.innerWidth - 16 && y < window.innerHeight - 16;
/** On a piece: a dot of paper to press, or a short arrow on paper. */
const paperAt = (points: Point[]): Mark[] => points.map(({ x, y }) => ({ x, y, turn: 0, bend: 0, size: dotSize() }));

/* ---------- arrows on the table ---------- */
/** Around the globe, beside its edge. Degrees from the right, clockwise. */
function around({ x, y, r }: Frame['globe'], degrees: number[]): Mark[] {
  const far = r + clamp(0.09 * r, 13, 26);
  return degrees.map(a => ({ x: x + far * Math.cos(a * RAD), y: y + far * Math.sin(a * RAD), turn: (a + 90) * RAD, bend: 1 / far, size: arrowLength() / 2, table: true }));
}
/** On the shadow around the base, along the way it takes when the light moves. In shares of the box of the base. */
const SHADOW: [number, number][] = [[-0.2, 0.62], [-0.17, 0.78], [-0.12, 0.94], [-0.42, 0.42], [-0.22, 0.9], [0.9, 1.26], [0.6, 1.3], [1.3, 0.8], [1.25, 0.3], [0.3, 1.28], [0, 1.15]];
function onShadow({ base: { x, y, w, h } }: Frame): Mark[] {
  const [mx, my, flat] = [x + w / 2, y + h / 2, (h / w) ** 2];
  return SHADOW.map(([across, down]) => {
    const [dx, dy] = [x + across * w - mx, y + down * h - my];
    // Along the oval, with its middle on the side the arrow bends to.
    const turn = Math.atan2(dx, -dy / flat);
    return { x: mx + dx, y: my + dy, turn, bend: 0.8 / Math.hypot(dx, dy), size: arrowLength() / 2, table: true };
  });
}

/* ---------- marks on a piece ---------- */
/** Inside the edge of the globe. */
const onGlobe = ({ x, y, r }: Frame['globe'], degrees: number[], share = 0.8) => degrees.map(a => ({ x: x + share * r * Math.cos(a * RAD), y: y + share * r * Math.sin(a * RAD) }));
/** On the last ring, by its outline, and only where a click falls on it for sure: its left end and, in an upright window,
 *  where that is out of the page, along the front. */
function onRings(frame: Frame): Point[] {
  const line = ringsOf(frame, true);
  const { x, y, w, h } = frame.rings;
  const [mx, my] = [x + w / 2, y + h / 2];
  return (prefersPortrait() ? [12, 9, 8, 7, 6, 5] : [12]).map(k => ({ x: mx + (line[2 * k] - mx) * 0.968, y: my + (line[2 * k + 1] - my) * 0.968 }));
}
const inBox = ({ x, y, w, h }: Rect, shares: [number, number][]) => shares.map(([across, down]) => ({ x: x + across * w, y: y + down * h }));

/* ---------- controls of the page ---------- */
/** The line goes to the words of a control, or to its box where it has one. */
function control(selector: string, boxed = false): Aim | null {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element || !isSeen(element)) return null;
  const lines = boxed ? [element.getBoundingClientRect()].map(({ x, y, width: w, height: h }) => ({ x, y, w, h })) : wordsIn([element]);
  if (!lines.length) return null;
  const [left, top] = [Math.min(...lines.map(({ x }) => x)) - 5, Math.min(...lines.map(({ y }) => y)) - 4];
  const [right, foot] = [Math.max(...lines.map(({ x, w }) => x + w)) + 5, Math.max(...lines.map(({ y, h }) => y + h)) + 5];
  const [mx, my] = [(left + right) / 2, (top + foot) / 2];
  if (!inWindow({ x: mx, y: my })) return null;
  const at = (x: number, y: number, right: number, down: number): Mark => ({ x, y, turn: 0, bend: 0, size: 1, looks: [right, down] });
  const own = { x: left, y: top, w: right - left, h: foot - top };
  return { spots: [at(right, my, 1, 0), at(mx, top, 0, -1), at(mx, foot, 0, 1), at(right - 24, top, 0, -1), at(right - 24, foot, 0, 1), at(left, my, -1, 0)], piece: [outlineOf(own)], own };
}

/* ---------- what counts as the gesture ---------- */
const ARROWS = /^(Arrow|Page|Home|End)/;
const dropped = (piece: Piece, handle: string) => (sign: Sign) =>
  (sign.by === 'drop' && sign.piece === piece) || (sign.by === 'key' && ARROWS.test(sign.key) && sign.on.matches(handle));
const entered = (sign: Sign, handle: string) => sign.by === 'key' && (sign.key === 'Enter' || sign.key === ' ') && sign.on.matches(handle);
const led = (place: Place) => (sign: Sign) => sign.by === 'studio' && sign.event.type === 'go' && sign.event.place === place;
/** Not on the way to another place: there the choices of this one are put back. */
const changed = (key: keyof State) => (sign: Sign) => sign.by === 'page' && sign.now.place === sign.was.place && sign.now[key] !== sign.was[key];
const arrived = (place: Place) => (sign: Sign) => sign.by === 'page' && sign.now.place === place && sign.was.place !== place;
const pressed = (selector: string) => (sign: Sign) => sign.by === 'press' && sign.on.closest(selector) !== null;

const [GLOBE, RINGS, LIGHT, PLANET, PRINT] = ['globe', 'rings', 'light', 'planet', 'print'].map(piece => `[data-piece='${piece}']`);

/** The sheet that is behind, by its strip that shows. */
function behind({ sheets, sheetOnTop }: Frame): Aim | null {
  const index = promptKeys.findIndex((_, i) => i !== sheetOnTop);
  const [back, front] = [sheets[index], sheets[sheetOnTop]];
  if (!back || back.there < 0.9) return null;
  const [x0, y0, x1, y1] = back.corners;
  const deep = (front.corners[1] + front.corners[3] - y0 - y1) / 4;
  if (deep < 6) return null;
  return { spots: paperAt([0.94, 0.86, 0.75, 0.62].map(t => ({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t + deep }))), piece: sheets.map(({ corners }) => [...corners]) };
}
/** The old photos on the table, but for the slips of paper that have none. */
function photos({ older, there }: Frame): Aim | null {
  const spots = older.flatMap(({ x, y, w, h, corners }, i) => (olderRuns[i].thumb ? paperAt([{ x: x + 0.3 * w, y: y - 0.3 * h }]).map(mark => ({ ...mark, own: [...corners] })) : []));
  return there.archive > 0.9 && spots.some(inWindow) ? { spots, piece: [], alike: true } : null;
}

/** Every hint, by place: what is there, not where it is, is said here. */
export const HINTS: Record<Place, Hint[]> = {
  home: [
    { name: 'light', live: true, gesture: 'drag', handle: LIGHT, follows: true, aim: frame => ({ spots: onShadow(frame), piece: [] }), done: dropped('light', LIGHT) },
    { name: 'globe', live: true, gesture: 'drag', handle: GLOBE, follows: true, aim: ({ globe }) => ({ spots: around(globe, [-128, -118, -138, -108, -42, -32, -52]), piece: [circleAt(globe)] }), done: dropped('globe', GLOBE) },
    { name: 'ring', gesture: 'click', handle: RINGS, follows: true, aim: frame => ({ spots: paperAt(onRings(frame)), piece: [ringsOf(frame, true)] }), done: sign => led('racing')(sign) || entered(sign, RINGS) },
    { name: 'wedge', gesture: 'click', handle: GLOBE, follows: true, aim: ({ globe }) => ({ spots: paperAt(onGlobe(globe, [-130, -145, -115, -45, -30])), piece: [circleAt(globe)] }), done: sign => led('orbitarium')(sign) || entered(sign, GLOBE) },
    { name: 'drawer', gesture: 'click', follows: true, aim: ({ drawer, base }) => ({ spots: paperAt([drawer]), piece: [ovalIn(base)] }), done: led('prompts') }
  ],
  racing: [
    { name: 'photos', gesture: 'drag', handle: RINGS, follows: true, aim: ({ front }) => ({ spots: paperAt(inBox(front, [[0.5, 0.86], [0.5, 0.14], [0.16, 0.5], [0.84, 0.5]])), piece: [outlineOf(front)] }), done: dropped('rings', RINGS) },
    {
      name: 'row', gesture: 'click', handle: '.ledge', follows: true,
      aim({ rows, front }) {
        const others = rows.filter(({ photo, there }) => there > 0.9 && Math.abs(photo.y - front.y - front.h / 2) > front.h / 2);
        return others.length ? { spots: paperAt(others.map(({ photo }) => photo)), piece: [outlineOf(front)], alike: true } : null;
      },
      done: changed('game')
    },
    { name: 'front', gesture: 'click', follows: true, aim: ({ front }) => ({ spots: paperAt(inBox(front, [[0.9, 0.18], [0.5, 0.18], [0.1, 0.18], [0.9, 0.84]])), piece: [outlineOf(front)] }), done: arrived('race') }
  ],
  race: [
    {
      name: 'print', gesture: 'drag', handle: PRINT, follows: true,
      aim({ prints: [print] }) {
        // On its margin, but with the middle of the mark on the paper: there it can be taken.
        const inward = (n: number, i: number) => n - Math.sign(n - (i % 2 ? print.y : print.x)) * 0.6 * dotSize();
        const [x0, y0, x1, y1, x2, y2, x3, y3] = print.corners.map(inward);
        const on = (ax: number, ay: number, bx: number, by: number, shares: number[]) => shares.map(t => ({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t }));
        const edges = [on(x3, y3, x2, y2, [0.5, 0.75, 0.25]), on(x0, y0, x3, y3, [0.2, 0.35, 0.8]), on(x0, y0, x1, y1, [0.5, 0.3]), on(x1, y1, x2, y2, [0.5])];
        return print.there < 0.98 ? null : { spots: paperAt(edges.flat()), piece: [pileOf(print)] };
      },
      done: dropped('print', PRINT)
    },
    { name: 'lap', gesture: 'point', aim: () => control('.race .actions button', true), done: pressed('.race .actions button') },
    { name: 'game', gesture: 'point', aim: () => control('.race .compare:not(.is-open) .link'), done: changed('other') }
  ],
  orbitarium: [
    { name: 'model', gesture: 'drag', handle: GLOBE, follows: true, aim: ({ globe }) => ({ spots: around(globe, [-150, -165, -135, -25, -10, 180, 0, 165]), piece: [circleAt(globe)] }), done: dropped('globe', GLOBE) },
    { name: 'open', gesture: 'click', handle: GLOBE, follows: true, aim: ({ globe }) => ({ spots: paperAt(onGlobe(globe, [-150, -165, -30, -15, 180, 0])), piece: [circleAt(globe)] }), done: arrived('author') }
  ],
  author: [
    {
      name: 'planet', gesture: 'drag', handle: PLANET, follows: true,
      aim: ({ globe, crown }) => {
        // Where a planet has its own rings the arrow stands on it: beside it there is no edge to follow.
        const ringed = crown < globe.y - 1.03 * globe.r;
        return { spots: ringed ? paperAt(onGlobe(globe, [-90, -120, -60], 0.72)) : around(globe, [-150, -135, -165, -30, -45, -15, 180, 0]), piece: [circleAt(globe)] };
      },
      done: dropped('planet', PLANET)
    },
    { name: 'body', gesture: 'point', aim: () => control('.author__bodies'), done: changed('body') },
    { name: 'half', gesture: 'point', aim: () => control('.author .compare:not(.is-open) .link'), done: changed('other') }
  ],
  prompts: [{ name: 'sheet', gesture: 'click', follows: true, aim: behind, done: changed('prompt') }],
  archive: [{ name: 'older', gesture: 'click', handle: '.print', follows: true, aim: photos, done: changed('older') }]
};
