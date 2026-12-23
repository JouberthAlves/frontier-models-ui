import { clamp } from '../../lib/math';
import type { Place } from '../../state/store';
import { touches, type Outline } from '../../studio/clear';
import type { Frame, Rect, Slab } from '../../studio/types';
import { ellipseIn, LEAN } from '../ellipse';
import { wordsIn } from '../useStage';

// Where a few words of the guide find room: never over ink, over something to press or over the piece they speak of,
// and off the rest of the model wherever the table has any room left.

export interface Point {
  x: number;
  y: number;
}
export interface Size {
  w: number;
  h: number;
}

/** What is on the page at a moment. */
export interface Room {
  page: Size;
  /** Lines of text, and what is seen of what can be pressed. */
  ink: Rect[];
  /** What can be pressed, to its edge. */
  grips: Rect[];
  /** Closed convex lines around the pieces of the model and the papers. */
  model: Outline[];
  /** Foot of the row of the menu, or 0: words in it would look like a part of it. */
  row: number;
}

/** px that stay free around the words of the guide: to the edge of the page, to ink, and to a piece. */
const EDGE = 10;
/** At the foot, what the buttons of a tag are higher than it. */
const FOOT = 8;
const [INK, PIECE] = [6, 5];

/* ---------- outlines ---------- */
const AROUND = 24;
export const circleAt = ({ x, y, r }: { x: number; y: number; r: number }): Outline =>
  Array.from({ length: AROUND }, (_, k) => (k / AROUND) * Math.PI * 2).flatMap(a => [x + r * Math.cos(a), y + r * Math.sin(a)]);
export const outlineOf = ({ x, y, w, h }: Rect): Outline => [x, y, x + w, y, x + w, y + h, x, y + h];
export const ovalIn = ({ x, y, w, h }: Rect): Outline => circleAt({ x: 0, y: 0, r: 1 }).map((n, i) => (i % 2 ? y + (h / 2) * (1 + n) : x + (w / 2) * (1 + n)));
/** The outer edge of the rings: they lean where the model is whole, and lie flat where it was opened. */
export function ringsOf({ rings }: Frame, leaning: boolean): Outline {
  if (!leaning) return ovalIn(rings);
  const [long, short] = ellipseIn(rings);
  const [c, s] = [Math.cos(LEAN), Math.sin(LEAN)];
  const [mx, my] = [rings.x + rings.w / 2, rings.y + rings.h / 2];
  return circleAt({ x: 0, y: 0, r: 0.5 }).flatMap((_, i, line) =>
    i % 2 ? [] : [mx + long * line[i] * c - short * line[i + 1] * s, my + long * line[i] * s + short * line[i + 1] * c]
  );
}

/** A row of the stands: from its ledge up, and as far to one side of the model as to the other. */
function rowOf({ globe, rings }: Frame, { x, y, h, photo }: Frame['rows'][number]): Outline {
  const left = Math.min(x, globe.x) - 0.09 * rings.w;
  const right = 2 * globe.x - left;
  return [left, y - h, right, y - h, right, y, globe.x, photo.y + h * 0.7, left, y];
}
/** A print of an open game lies on a pile that shows a little around it. */
export const pileOf = ({ corners, x, y }: Slab): Outline => corners.map((n, i) => (i % 2 ? y + (n - y) * 1.05 : x + (n - x) * 1.04));

function modelIn(place: Place, frame: Frame): Outline[] {
  const { globe, axis, base, crank, prints, sheets, older, rows } = frame;
  const seen = (papers: Slab[]) => papers.filter(({ there }) => there > 0.5);
  // Out of focus behind the print there is nothing left to cover.
  if (place === 'race') return seen(prints).map(pileOf);
  const oval = ringsOf(frame, place === 'home' || place === 'prompts');
  if (place === 'archive') return [...seen(older).map(({ corners }) => [...corners]), oval];
  const shaft: Outline = [globe.x, globe.y - 5, axis.x + 5, axis.y, axis.x - 5, axis.y, globe.x - 10, globe.y];
  const model = [circleAt(globe), shaft, ovalIn(base), circleAt({ ...crank, r: 0.12 * globe.r })];
  if (place === 'racing') return [...rows.filter(({ there }) => there > 0.5).map(row => rowOf(frame, row)), ...model, lowOf(frame)];
  return [...(place === 'prompts' ? seen(sheets).map(({ corners }) => [...corners]) : []), oval, ...model];
}
/** The rings of the stands that lie on the table: the lower part of their box. */
const lowOf = ({ rings: { x, y, w, h }, base }: Frame) => ovalIn({ x, y: Math.max(y, base.y - 0.16 * w), w, h: Math.min(h, y + h - base.y + 0.16 * w) });

/* ---------- ink ---------- */
const WORDS = 'h1, h2, h3, p, dt, dd, .sides span, .print__ink';
/** Older browsers do not know the question: there everything counts as seen. A title that is only for the ear is cut away. */
export const isSeen = (element: Element) =>
  !element.closest('.guide, .guide-ask, .hidden') &&
  (element.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true) &&
  getComputedStyle(element).clipPath !== 'inset(50%)';
const boxOf = (element: Element): Rect => {
  const { x, y, width: w, height: h } = element.getBoundingClientRect();
  return { x, y, w, h };
};

/** What is seen of a control: its paper, or only its words or its sign where it lies in ink on the table. */
function seenOf(element: Element): Rect {
  const box = boxOf(element);
  if (element.matches('.track') || !/^(transparent|rgba\(.*, 0\))$/.test(getComputedStyle(element).backgroundColor)) return box;
  const parts = [...wordsIn([element]), ...[...element.querySelectorAll('svg, .tag, .ledge span')].map(boxOf)];
  if (!parts.length) return box;
  const [x, y] = [Math.min(...parts.map(one => one.x)), Math.min(...parts.map(one => one.y))];
  return { x, y, w: Math.max(...parts.map(one => one.x + one.w)) - x, h: Math.max(...parts.map(one => one.y + one.h)) - y };
}

/** Measures the page: only when something of the guide looks for its place, never on every frame. */
export function measureRoom(place: Place, frame: Frame): Room {
  const page = { w: window.innerWidth, h: document.querySelector('.ui')?.getBoundingClientRect().height ?? window.innerHeight };
  const ui = document.querySelector('.ui') ?? document.body;
  // An old print is a button as large as its photo: only its name counts, as on any paper.
  const pressed = [...ui.querySelectorAll('button:not(.print), a, .tag, .menu__tag, .names__tag, .track')].filter(isSeen);
  const words = wordsIn([...ui.querySelectorAll(WORDS)].filter(isSeen));
  const ink = [...pressed.map(seenOf), ...words].filter(({ x, y, w, h }) => w > 2 && h > 2 && x < page.w && y < window.innerHeight && x + w > 0 && y + h > 0);
  const row = place === 'home' ? undefined : document.querySelector('.language')?.getBoundingClientRect().bottom;
  return { page, ink, grips: pressed.map(boxOf), model: modelIn(place, frame), row: row ?? 0 };
}

/* ---------- places ---------- */
const meets = (a: Rect, b: Rect, air: number) => a.x < b.x + b.w + air && a.x + a.w > b.x - air && a.y < b.y + b.h + air && a.y + a.h > b.y - air;
const inPage = ({ x, y, w, h }: Rect, { page }: Room) => x >= EDGE && y >= EDGE && x + w <= page.w - EDGE && y + h <= page.h - FOOT;
const offInk = (box: Rect, { ink }: Room, air = INK) => !ink.some(one => meets(box, one, air));
const offModel = (box: Rect, { model }: Room) => !model.some(line => touches(line, box, PIECE));

/** The table is open there: neither ink nor a piece of the model. */
export const isOpen = (box: Rect, room: Room) => inPage(box, room) && offInk(box, room) && offModel(box, room);

/** The first of some corners where a box of this size finds the table open or, if none does, the closest place to the first
 *  one that is. */
export function findOpen({ w, h }: Size, corners: Point[], room: Room): Point | null {
  const good = corners.find(({ x, y }) => isOpen({ x, y, w, h }, room));
  if (good) return good;
  let best: Point | null = null;
  let least = Infinity;
  // The rows of the search go through the line of the first one: beside it the words stay on that line.
  for (let y = corners[0].y % 8; y + h < room.page.h; y += 8)
    for (let x = EDGE; x + w <= room.page.w - EDGE; x += 6) {
      const far = Math.hypot(x - corners[0].x, y - corners[0].y);
      if (far < least && isOpen({ x, y, w, h }, room)) [best, least] = [{ x, y }, far];
    }
  return best;
}

/** A straight line and a box have a point in common. */
function crosses(ax: number, ay: number, bx: number, by: number, { x, y, w, h }: Rect, air: number): boolean {
  let [from, to] = [0, 1];
  for (const [start, way, low, high] of [[ax, bx - ax, x - air, x + w + air], [ay, by - ay, y - air, y + h + air]]) {
    if (Math.abs(way) < 1e-6) {
      if (start < low || start > high) return false;
      continue;
    }
    const [one, two] = [(low - start) / way, (high - start) / way];
    from = Math.max(from, Math.min(one, two));
    to = Math.min(to, Math.max(one, two));
  }
  return from <= to;
}

/** Where a mark may stand on the page, and what the words beside it may not cover. */
export interface Aim {
  /** The best one is chosen by the words: earlier ones are preferred. */
  spots: Mark[];
  piece: Outline[];
  /** Box of the control it speaks of: ink, but its own. */
  own?: Rect;
  /** No spot is better than another. */
  alike?: true;
}
export interface Mark extends Point {
  /** Direction of the gesture, in radians, and how much its arrow bends: one over the radius of the bend, in px. */
  turn: number;
  bend: number;
  /** px around the mark that belong to it. */
  size: number;
  /** Ink on the table: no piece may be under it. */
  table?: true;
  /** The way out of the side of a control that it stands on, right and down: its line goes on that way, not along the side. */
  looks?: [number, number];
  /** The one it stands on, where there are many. */
  own?: Outline;
}
export interface Pinned {
  /** Which of the spots; -1 where none of them can be marked. */
  spot: number;
  /** Corner of the words, from the spot; or on the page, where they had to go to a quiet place far from it. */
  x: number;
  y: number;
  far: boolean;
  /** How far from the best side of the piece: to compare with words of another shape. */
  cost: number;
}

/** What makes a place worse, as px of distance on a page 1000 px long: to lie over a piece that the words do not speak of,
 *  and over more of them; to touch the room of a control; to stand in the row of the menu; to take a later spot; and a
 *  line that is lost over dark pieces, for each px of it, or that runs along the side of its control. */
const COST = { over: 170, more: 45, grip: 110, row: 120, later: 8, dark: 1.3, aside: 60 };
/** The longest line, over the longer side of the page. */
const REACH = 0.32;
/** Cosine of the widest angle between a line and the way out of the control it goes to. */
const STRAIGHT = 0.8;
const SAMPLES = [0.2, 0.4, 0.6, 0.8, 1];

/** The two ends of an arrow and its middle are on the open table. */
const onTable = ({ x, y, turn, bend, size }: Mark, { model }: Room) =>
  [-1, 0, 1].every(end => {
    const [along, aside] = [end * size, (end * size) ** 2 * bend * 0.5];
    const at = { x: x + along * Math.cos(turn) - aside * Math.sin(turn), y: y + along * Math.sin(turn) + aside * Math.cos(turn), w: 0, h: 0 };
    return !model.some(line => touches(line, at, 4));
  });
/** Where the words end: the point of their box that is closest to a mark. */
export const endOf = ({ x, y, w, h }: Rect, to: Point): Point => ({ x: clamp(to.x, x, x + w), y: clamp(to.y, y, y + h) });

/** Finds the side with room beside one of the spots; without any, a quiet place near the foot. The places of the whole
 *  page are weighed, for few of them are open, and then the ones around the best. */
export function pin({ spots, piece, own, alike }: Aim, { w, h }: Size, page: Room, gap: number): Pinned | null {
  const apart = ({ x, y, w, h }: Rect) => !own || !meets({ x: x + w / 2, y: y + h / 2, w: 0, h: 0 }, own, 1);
  const room = { ...page, ink: page.ink.filter(apart), grips: page.grips.filter(apart) };
  const long = Math.max(room.page.w, room.page.h);
  const scale = long / 1000;
  const good = spots.flatMap((spot, index) => {
    const mark = { x: spot.x - spot.size, y: spot.y - spot.size, w: 2 * spot.size, h: 2 * spot.size };
    return inPage(mark, room) && offInk(mark, room, 2) && !(spot.table && !onTable(spot, room)) ? [{ spot, index, mark, late: alike ? 0 : index * COST.later * scale }] : [];
  });
  let best: Pinned | null = null;
  let least = Infinity;

  function weigh(box: Rect) {
    /** The part of the cost that is the same for every spot, asked only where one of them could use the place. */
    let here: number | null = null;
    for (const { spot, index, mark, late } of good) {
      const end = endOf(box, spot);
      const far = Math.hypot(end.x - spot.x, end.y - spot.y);
      if (far < spot.size + gap || far > REACH * long || far + late >= least) continue;
      here ??= offInk(box, room) && !piece.some(line => touches(line, box, PIECE)) ? spoiled(box, room) * scale : Infinity;
      /** How far the line goes out of the side of its control: never back, over the control itself. */
      const out = spot.looks ? (end.x - spot.x) * spot.looks[0] + (end.y - spot.y) * spot.looks[1] : far;
      if (out < -0.5) continue;
      // Of two places as close, the one whose middle is closer: the words do not hang from their corner.
      const near = far + late + here + 0.12 * Math.hypot(box.x + w / 2 - spot.x, box.y + h / 2 - spot.y);
      if (near >= least || meets(box, mark, 2) || (spot.own && touches(spot.own, box, PIECE))) continue;
      if (room.ink.some(one => crosses(spot.x, spot.y, end.x, end.y, one, 5))) continue;
      const dark = SAMPLES.filter(t => room.model.some(line => touches(line, { x: spot.x + (end.x - spot.x) * t, y: spot.y + (end.y - spot.y) * t, w: 0, h: 0 }, 0)));
      const cost = near + (dark.length / SAMPLES.length) * far * COST.dark + (out < STRAIGHT * far ? COST.aside * scale : 0);
      if (cost < least) [best, least] = [{ spot: index, x: box.x - spot.x, y: box.y - spot.y, far: false, cost }, cost];
    }
  }
  /** From one corner to the other, so many px from one place to the next. */
  function search(left: number, top: number, right: number, foot: number, step: number) {
    for (let y = Math.max(EDGE, top); y <= Math.min(foot, room.page.h - h - FOOT); y += step)
      for (let x = Math.max(EDGE, left); x <= Math.min(right, room.page.w - w - EDGE); x += step) weigh({ x, y, w, h });
  }
  const step = clamp(long / 100, 6, 20);
  if (good.length) search(0, 0, room.page.w, room.page.h, step);
  const found = best as Pinned | null;
  if (found) {
    const [x, y] = [spots[found.spot].x + found.x, spots[found.spot].y + found.y];
    search(x - step, y - step, x + step, y + step, step / 4);
    return best;
  }
  for (let y = page.page.h - h - FOOT; y > page.page.h / 2; y -= 4)
    for (let x = page.page.w - EDGE - w; x >= EDGE; x -= 8) if (isOpen({ x, y, w, h }, page)) return { spot: good[0]?.index ?? -1, x, y, far: true, cost: long };
  return null;
}
/** What a place loses by what is around it, besides its distance. */
function spoiled(box: Rect, { model, grips, row }: Room): number {
  const over = model.filter(line => touches(line, box, PIECE)).length;
  return (over ? COST.over + (over - 1) * COST.more : 0) + (grips.some(one => meets(box, one, 1)) ? COST.grip : 0) + (box.y < row ? COST.row : 0);
}
