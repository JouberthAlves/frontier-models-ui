import { olderRuns, type Benchmark } from '../../data/archive';
import { clamp } from '../../lib/math';
import type { Layout, Rect } from '../types';

// How the old runs lie on the table, in px of the page: everything is worked out from the room there is for them. The
// still version (src/ui/still) lays them the same way: nothing here may need three.js.

export const GROUPS: Benchmark[] = ['racing', 'orbitarium'];
/** px. The pictures have 1600 and 1440 px (scripts/lib/thumbs.mjs): on a screen of two pixels per px, much larger than
 *  this they would look soft. */
const LARGEST: Record<Benchmark, number> = { racing: 800, orbitarium: 560 };
/** The same for a slip: a run without a picture is only its name on a piece of paper. */
const SLIP = 380;
/** Degrees a paper is turned on the table, to either side, and in the hand, and how far from its place in the row it
 *  fell: shares of its width. */
export const TURN = { table: 3.4, hand: 0.7 };
export const ASTRAY = { aside: 0.03, along: 0.022 };
/** Repeatable, so the table looks the same on every visit. */
export const scatter = (i: number, k: number) => {
  const n = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return (n - Math.floor(n)) * 2 - 1;
};

/** The old runs of one benchmark: the ones with a picture, and the ones that are only a slip of paper with a name. */
interface Heap {
  benchmark: Benchmark;
  prints: number;
  slips: number;
}
interface Group {
  benchmark: Benchmark;
  title: { x: number; y: number };
  /** One for each run: the prints and then the slips, in reading order. */
  papers: Rect[];
  /** Where the last of them ends. */
  end: number;
}
export interface Deal {
  groups: Group[];
  /** px from one group to the other when each has the room for itself, side by side. 0: both are in the picture. */
  pitch: number;
}

/** Width over height of the pictures. */
export const SHAPES: Record<Benchmark, number> = { racing: 16 / 9, orbitarium: 1 };
/** Cream around a picture, as a share of the width of its paper. */
export const MARGIN = 0.036;
/** px. Letters of the names, the same as `.print__ink` in archive.css, and the paper they take: two lines. */
const lettersOf = (unit: number) => clamp(1.02 * unit, 14, 18);
const captionOf = (unit: number) => 2.2 * lettersOf(unit) + 6;
/** px. A slip is as high as a finger needs. */
const slipOf = (unit: number) => Math.max(44, captionOf(unit) + 8);
/** px. The least between two slips in the place of one print. */
const SLIT = 6;
/** px. The narrowest paper that holds a name in two lines, and the widest that is still a small print. */
const NARROW = 84;
const widestOf = (unit: number) => Math.max(232, 12.4 * unit);
/** px. A title and the air under it, and the line under the last row in an upright window. */
const titleOf = (room: Rect) => clamp(0.056 * room.h, 38, 56);
const NOTE = 32;
/** px of the next group that show at the edge: the table goes on. */
const PEEK = 14;

const heightOf = (benchmark: Benchmark, w: number, unit: number) => (w * (1 - 2 * MARGIN)) / SHAPES[benchmark] + w * MARGIN + captionOf(unit);
const airOf = (w: number) => Math.max(8, 0.13 * w);

interface Room extends Rect {
  /** px of one hundredth of the composition, `--u` in the style sheets: what the letters are measured by. */
  unit: number;
}

/** Rows of a heap with papers so wide. Slips lie one over the other where the last row of prints has a hole, and the ones
 *  that are left have rows of their own. */
function rowsOf({ benchmark, prints, slips }: Heap, columns: number, w: number, unit: number) {
  const [tall, slip, air] = [heightOf(benchmark, w, unit), slipOf(unit), airOf(w)];
  const full = Math.ceil(prints / columns);
  const holes = full * columns - prints;
  const stack = Math.max(1, Math.floor((tall + SLIT) / (slip + SLIT)));
  const inside = Math.min(slips, holes * stack);
  const after = Math.ceil((slips - inside) / columns);
  return { tall, slip, air, full, stack, inside, after, height: full * (tall + air) + after * (slip + air) - air };
}

/** Widths of the papers of some groups, one under the other, as large as the room lets them be with so many columns. */
function widths(room: Room, heaps: Heap[], columns: number[], between: number): number[] {
  const widest = columns.map(n => Math.min(widestOf(room.unit), (room.w - 8 * (n - 1)) / n, room.w / (n + 0.13 * (n - 1))));
  const tall = (share: number) =>
    heaps.reduce((sum, heap, k) => sum + titleOf(room) + rowsOf(heap, columns[k], widest[k] * share, room.unit).height, between * (heaps.length - 1));
  let [low, high] = [0, 1];
  if (tall(1) <= room.h) low = 1;
  for (let i = 0; i < 16; i++) {
    const middle = (low + high) / 2;
    if (tall(middle) <= room.h) low = middle;
    else high = middle;
  }
  return widest.map(w => w * low);
}

/** The best number of columns for each group. A last row with one paper looks forgotten, and so does a bare side. */
function columnsFor(room: Room, heaps: Heap[], between: number) {
  let best = { columns: heaps.map(() => 3), widths: [] as number[], score: -Infinity };
  const lonely = ({ prints, slips }: Heap, n: number) => (prints % n === 1 && !slips ? 0.75 : 1);
  const all = heaps.reduce<number[][]>((list, { prints }) => list.flatMap(before => Array.from({ length: Math.max(1, prints - 1) }, (_, i) => [...before, i + 2])), [[]]);
  for (const columns of all) {
    const w = widths(room, heaps, columns, between);
    // As large as they can by the area of the picture: a square one looks larger than its width says.
    const spread = (k: number) => 0.6 + 0.4 * Math.min(1, (1.13 * columns[k] * w[k]) / room.w);
    const large = Math.min(...heaps.map((heap, k) => (heap.benchmark === 'racing' ? 0.8 : 1) * w[k] * lonely(heap, columns[k]) * spread(k)));
    // Before anything else, wide enough for the names.
    const score = large + (w.every(width => width >= NARROW) ? 1000 : 0);
    if (score > best.score) best = { columns, widths: w, score };
  }
  return best;
}

function dealTable(room: Room, heaps: Heap[], note: boolean): Deal {
  const between = note ? NOTE + 20 : Math.max(18, 0.045 * room.h);
  const inside = note ? { ...room, h: room.h - NOTE } : room;
  const both = columnsFor(inside, heaps, between);
  const apart = both.widths.some(w => w < NARROW);
  const page = apart ? { ...inside, w: room.w - PEEK } : inside;
  const alone = apart && heaps.map(heap => columnsFor(page, [heap], 0));
  const pitch = apart ? room.w : 0;

  const sizes = heaps.map((heap, k) => {
    const n = alone ? alone[k].columns[0] : both.columns[k];
    const w = alone ? alone[k].widths[0] : both.widths[k];
    return { n, w, ...rowsOf(heap, n, w, room.unit) };
  });
  const together = sizes.reduce((sum, { height }) => sum + titleOf(inside) + height, between);
  const rows = sizes.reduce((sum, { full, after }) => sum + full + after, 0);

  let y = room.y;
  const groups = heaps.map(({ benchmark, prints, slips }, k): Group => {
    const { n, w, tall, slip, air, full, stack, inside: held, after, height } = sizes[k];
    const x = page.x + k * pitch;
    const step = w + (n > 1 ? clamp((page.w - n * w) / (n - 1), 8, 0.42 * w) : 0);
    if (apart) y = room.y;
    const title = { x, y };
    const top = y + titleOf(inside);
    // What is left of the height goes between the rows, up to a point.
    const spare = apart ? (inside.h - titleOf(inside) - height) / (full + after) : (inside.h - together) / rows;
    const gap = air + clamp(spare, 0, (apart ? 0.34 : 0.17) * w);
    const papers = Array.from({ length: prints }, (_, i) => ({ x: x + (i % n) * step, y: top + Math.floor(i / n) * (tall + gap), w, h: tall }));
    const [last, below] = [top + (full - 1) * (tall + gap), top + full * (tall + gap)];
    for (let i = 0; i < slips; i++) {
      const hole = prints - (full - 1) * n + Math.floor(i / stack);
      const [column, line] = i < held ? [hole, i % stack] : [(i - held) % n, Math.floor((i - held) / n)];
      const between = i < held ? (tall - stack * slip) / Math.max(1, stack - 1) : gap;
      papers.push({ x: x + column * step, y: (i < held ? last : below) + line * (slip + Math.min(between, gap)), w, h: slip });
    }
    const end = Math.max(...papers.map(paper => paper.y + paper.h));
    y = end + gap - air + between;
    return { benchmark, title, papers, end };
  });
  return { groups, pitch };
}

/** A print in the hand, in the middle of the room: as large as it goes, with more ink under the picture. */
function heldIn(room: Rect, benchmark: Benchmark, widest: number): Rect {
  const under = (w: number) => clamp(0.2 * w, 104, 150);
  const tall = (1 - 2 * MARGIN) / SHAPES[benchmark] + MARGIN;
  let w = Math.min(room.w, widest);
  // What is under the picture gets smaller with it: a few rounds settle both.
  for (let i = 0; i < 6; i++) w = Math.min(w, (room.h - under(w)) / tall);
  return middleOf(room, w, w * tall + under(w));
}
/** The same for a slip: nothing on it but ink. */
const slipIn = (room: Rect, widest: number): Rect => {
  const w = Math.min(room.w, widest);
  return middleOf(room, w, Math.min(room.h, 0.42 * w));
};
const middleOf = ({ x, y, w: wide, h: tall }: Rect, w: number, h: number): Rect => ({ x: x + (wide - w) / 2, y: y + (tall - h) / 2, w, h });

/** Everything on the table seen from above. `lens`: its focal length in px, and the model in its units: how high the
 *  table is under it, and how far its rings reach. */
export function layTable({ width, height, column }: Layout, free: Rect, lens: { focal: number; floor: number; reach: number }) {
  const beside = free.x > 0.08 * width;
  const u = Math.min(width / 100, height / 54);
  const edge = beside ? column.x : Math.max(0.036 * width, 14);
  const left = beside ? free.x + 2.2 * u : edge;
  const top = free.y + (beside ? 1.5 * u : 4);
  const room = { unit: u, x: left, y: top, w: width - edge - left, h: free.y + free.h - top - (beside ? Math.max(1.8 * u, 8) : 6) };
  const heaps = GROUPS.map(benchmark => {
    const own = olderRuns.filter(run => run.benchmark === benchmark);
    const slips = own.filter(run => !run.thumb).length;
    return { benchmark, prints: own.length - slips, slips };
  });
  const hand = beside ? { x: room.x, y: room.y + 0.02 * room.h, w: room.w, h: 0.96 * room.h } : { x: 12, y: free.y + 8, w: width - 24, h: free.h - 16 };

  // The rings are closer to the lens than the table: larger, and pushed away from the middle of the page.
  const wide = beside ? Math.min(free.x - column.x, column.y - free.y - 3 * u) : 0.95 * width;
  const scale = wide / (2 * lens.reach + (-lens.floor * wide) / lens.focal);
  const nearer = 1 / (1 + (lens.floor * scale) / lens.focal);
  const middle = beside ? { x: column.x + (free.x - column.x) / 2, y: free.y + Math.max(1.2 * u + wide / 2, 0.47 * (column.y - free.y)) } : { x: -wide / 2 - 5, y: free.y + 0.42 * free.h };
  return {
    deal: dealTable(room, heaps, !beside),
    /** A print in the hand, for each group, and a slip. */
    held: GROUPS.map(benchmark => heldIn(hand, benchmark, LARGEST[benchmark])),
    bare: slipIn(hand, SLIP),
    /** px of the page over the foot of the model, and px per unit on the table. */
    foot: { x: width / 2 + (middle.x - width / 2) / nearer, y: height / 2 + (middle.y - height / 2) / nearer, scale }
  };
}
