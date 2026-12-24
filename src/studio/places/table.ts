import { olderRuns, type Benchmark, type Run } from '../../data/archive';
import { versionOf } from '../../data/prompts';
import { pt } from '../../i18n/archive';
import { clamp, clamp01 } from '../../lib/math';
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

/** The old runs of one benchmark: the ones with a picture, and the ones that are only a slip of paper. Each one by how
 *  wide the words of its name are. */
interface Heap {
  benchmark: Benchmark;
  prints: number[][];
  slips: number[][];
}
interface Group {
  benchmark: Benchmark;
  title: { x: number; y: number };
  /** One for each run: the prints and then the slips, in reading order. */
  papers: Rect[];
  /** The part of the table that each one is on, and the ones that this group takes, from the first to the last. */
  parts: number[];
  first: number;
  last: number;
  /** Where the lowest of them ends. */
  end: number;
}
export interface Deal {
  groups: Group[];
  /** px from one part of the table to the next, where not all of it is in the picture. 0: it is. */
  pitch: number;
  /** How many parts there are. */
  parts: number;
}

/** Width over height of the pictures. */
export const SHAPES: Record<Benchmark, number> = { racing: 16 / 9, orbitarium: 1 };
/** Cream around a picture, as a share of the width of its paper. */
export const MARGIN = 0.036;
/** px. Letters of the names, the same as `.print__ink` in archive.css. */
const lettersOf = (unit: number) => clamp(1.02 * unit, 14, 18);
/** The height of their line, and the px beside and around them on a print and on a slip. */
const LINE = 1.1;
const BESIDE = { print: 11, slip: 14 };
const AROUND = { print: 6, slip: 14 };
/** How wide a word is, in the size of its letters: a little more than it takes, for all of them stay on the paper. */
const LETTERS: [RegExp, number][] = [[/[il .-]/, 0.27], [/[rtf]/, 0.32], [/[mMW]/, 0.72], [/[A-Z]/, 0.58], [/./, 0.465]];
const wideOf = (word: string) => [...word].reduce((sum, letter) => sum + (LETTERS.find(([kind]) => kind.test(letter))?.[1] ?? 0), 0);
const SPACE = 0.2;
/** The version stays in one piece, here in the language where it is longer. */
const wordsOf = (run: Run) => [...run.model.split(' '), versionOf(run, pt.before)].map(wideOf);
/** Lines that the longest of some names takes on a paper so wide. */
function linesOf(names: number[][], room: number): number {
  const of = (words: number[]) => {
    let [lines, end] = [1, 0];
    for (const word of words) {
      if (end && end + SPACE + word > room) [lines, end] = [lines + 1, word];
      else end += (end && SPACE) + word;
    }
    return lines;
  };
  return Math.max(1, ...names.map(of));
}
/** px. The least between two slips in the place of one print, and the least of one: what a finger needs. */
const SLIT = 6;
const FINGER = 44;
/** px. The narrowest print worth looking at, over the text and beside it, and the widest that is still a small one. */
const NARROW = { over: 84, beside: 118 };
const widestOf = (unit: number) => Math.max(232, 12.4 * unit);
/** px. A title and the air under it, and the line under the last row in an upright window. */
const titleOf = (room: Rect) => clamp(0.056 * room.h, 38, 56);
const NOTE = 32;
/** px of the next part that show at the edge, for the table goes on, and the air before them. */
const PEEK = 14;
const GAP = 12;
/** Parts that one group may take. */
const MOST = 4;

const airOf = (w: number) => Math.max(8, 0.13 * w);

interface Room extends Rect {
  /** px of one hundredth of the composition, `--u` in the style sheets: what the letters are measured by. */
  unit: number;
}

/** Rows of a heap with papers so wide, on so many parts of the table. Slips lie one over the other where the last row of
 *  prints has a hole, and the ones that are left have rows of their own. */
function rowsOf({ benchmark, prints, slips }: Heap, columns: number, w: number, unit: number, parts: number) {
  const letters = lettersOf(unit);
  const ink = (names: number[][], kind: 'print' | 'slip') => linesOf(names, (w - BESIDE[kind]) / letters) * LINE * letters + AROUND[kind];
  const tall = (w * (1 - 2 * MARGIN)) / SHAPES[benchmark] + w * MARGIN + ink(prints, 'print');
  const slip = Math.max(FINGER, ink(slips, 'slip'));
  const air = airOf(w);
  const full = Math.ceil(prints.length / columns);
  const stack = Math.max(1, Math.floor((tall + SLIT) / (slip + SLIT)));
  const inside = Math.min(slips.length, (full * columns - prints.length) * stack);
  const after = Math.ceil((slips.length - inside) / columns);
  const each = Math.ceil((full + after) / parts);
  return { tall, slip, air, full, stack, inside, after, each, height: parts > 1 ? each * (tall + air) - air : full * (tall + air) + after * (slip + air) - air };
}

/** Widths of the papers of some groups, one under the other, as large as the room lets them be with so many columns. */
function widths(room: Room, heaps: Heap[], columns: number[], between: number, parts: number): number[] {
  const widest = columns.map(n => Math.min(widestOf(room.unit), (room.w - 8 * (n - 1)) / n, room.w / (n + 0.13 * (n - 1))));
  const fits = (share: number) =>
    heaps.reduce((sum, heap, k) => sum + titleOf(room) + rowsOf(heap, columns[k], widest[k] * share, room.unit, parts).height, between * (heaps.length - 1)) <= room.h;
  // From the largest down: a narrower paper is not always a lower one, for its name may take one line more.
  let share = 1;
  while (share > 0.2 && !fits(share)) share -= 0.01;
  return widest.map(w => w * share);
}

/** The best number of columns for each group. A last row with one paper looks forgotten, and so does a bare side. */
function columnsFor(room: Room, heaps: Heap[], between: number, narrow: number, parts = 1) {
  let best = { columns: heaps.map(() => 3), widths: heaps.map(() => 0), wide: false, score: -Infinity };
  const lonely = ({ prints, slips }: Heap, n: number) => (prints.length % n === 1 ? (slips.length ? 0.9 : 0.75) : 1);
  const all = heaps.reduce<number[][]>((list, { prints }) => list.flatMap(before => Array.from({ length: Math.max(1, prints.length - 1) }, (_, i) => [...before, i + 2])), [[]]);
  for (const columns of all) {
    const w = widths(room, heaps, columns, between, parts);
    const wide = w.every(width => width >= narrow);
    // As large as they can by the area of the picture: a square one looks larger than its width says. Where they are
    // too small nothing else counts.
    const spread = (k: number) => 0.6 + 0.4 * Math.min(1, (1.13 * columns[k] * w[k]) / room.w);
    const large = Math.min(...heaps.map((heap, k) => (heap.benchmark === 'racing' ? 0.8 : 1) * w[k] * (wide ? lonely(heap, columns[k]) * spread(k) : 1)));
    const score = large + (wide ? 1000 : 0);
    if (score > best.score) best = { columns, widths: w, wide, score };
  }
  return best;
}

/** One group by itself, on as few parts of the table as its papers need to be large enough. */
function alone(room: Room, heap: Heap) {
  let best = { parts: 1, ...columnsFor(room, [heap], 0, NARROW.over) };
  for (let parts = 2; !best.wide && parts <= MOST; parts++) {
    const next = columnsFor(room, [heap], 0, NARROW.over, parts);
    if (next.wide || next.widths[0] > best.widths[0]) best = { parts, ...next };
  }
  return best;
}

/** `edge`: px from the room to the side of the window. */
function dealTable(room: Room, heaps: Heap[], beside: boolean, edge: number): Deal {
  const between = beside ? Math.max(18, 0.045 * room.h) : NOTE + 20;
  const inside = beside ? room : { ...room, h: room.h - NOTE };
  const both = columnsFor(inside, heaps, between, beside ? NARROW.beside : NARROW.over);
  const apart = !both.wide;
  const pitch = apart ? room.w + edge - PEEK : 0;
  const page = apart ? { ...inside, w: Math.min(room.w, pitch - GAP) } : inside;

  const sizes = heaps.map((heap, k) => {
    const { columns, widths, parts } = apart ? alone(page, heap) : { columns: [both.columns[k]], widths: [both.widths[k]], parts: 1 };
    const [n, w] = [columns[0], widths[0]];
    return { n, w, parts, ...rowsOf(heap, n, w, room.unit, parts) };
  });
  const together = sizes.reduce((sum, { height }) => sum + titleOf(inside) + height, between);
  const rows = sizes.reduce((sum, { full, after }) => sum + full + after, 0);

  let [y, first] = [room.y, 0];
  const groups = heaps.map(({ benchmark, prints, slips }, k): Group => {
    const { n, w, parts: taken, tall, slip, air, full, stack, inside: held, each, height } = sizes[k];
    const from = first;
    const step = w + (n > 1 ? clamp((page.w - n * w) / (n - 1), 8, 0.42 * w) : 0);
    if (apart) y = room.y;
    const top = y + titleOf(inside);
    // What is left of the height goes between the rows, up to a point.
    const spare = apart ? (inside.h - titleOf(inside) - height) / Math.max(1, each - 1) : (inside.h - together) / rows;
    const gap = air + clamp(spare, 0, (apart ? 0.34 : 0.17) * w);
    const papers: Rect[] = [];
    const parts: number[] = [];
    const put = (row: number, column: number, down: number, h: number) => {
      const part = Math.floor(row / each);
      parts.push(apart ? from + part : 0);
      papers.push({ x: room.x + (from + part) * pitch + column * step, y: top + (row % each) * (tall + gap) + down, w, h });
    };
    prints.forEach((_, i) => put(Math.floor(i / n), i % n, 0, tall));
    const slit = Math.min(gap, (tall - stack * slip) / Math.max(1, stack - 1));
    slips.forEach((_, i) => {
      if (i < held) return put(full - 1, prints.length - (full - 1) * n + Math.floor(i / stack), (i % stack) * (slip + slit), slip);
      const line = Math.floor((i - held) / n);
      // Under the prints a row of slips is as low as they are.
      const lower = taken > 1 ? 0 : line * (slip - tall);
      put(full + line, (i - held) % n, lower, slip);
    });
    const end = Math.max(...papers.map(paper => paper.y + paper.h));
    const group = { benchmark, title: { x: room.x + from * pitch, y }, papers, parts, first: from, last: from + taken - 1, end };
    y = end + gap - air + between;
    if (apart) first += taken;
    return group;
  });
  return { groups, pitch, parts: Math.max(1, first) };
}

/** Where the title of a group stands while the table slides, in px of the table: it goes along with all the parts of its
 *  group. And how much that group is the one in the picture. */
export function headOf({ title, first, last }: Group, { pitch }: Deal, slide: number) {
  const part = clamp(slide, first, last);
  return { x: title.x + (part - first) * pitch, there: pitch ? clamp01(1.5 - 2 * Math.abs(slide - part)) : 1 };
}

/** What is in the hand: its paper, how wide the picture on it is, and the px to the left of its ink where that stands beside
 *  the picture, or 0 where it stands under it. */
export interface Held extends Rect {
  picture: number;
  side: number;
}
/** px of height under which a room has more to give at the side of a picture than under it, and what the ink takes there. */
const LOW = 420;
const inkBeside = (room: Rect) => clamp(0.36 * room.w, 172, 250);

/** A print in the hand, in the middle of the room: as large as it goes, with more ink under the picture or beside it. */
function heldIn(room: Rect, benchmark: Benchmark, widest: number): Held {
  const under = (w: number) => clamp(0.2 * w, 104, 150);
  const tall = (1 - 2 * MARGIN) / SHAPES[benchmark] + MARGIN;
  let w = Math.min(room.w, widest);
  // What is under the picture gets smaller with it: a few rounds settle both.
  for (let i = 0; i < 6; i++) w = Math.min(w, (room.h - under(w)) / tall);
  const standing = { ...middleOf(room, w, w * tall + under(w)), picture: w * (1 - 2 * MARGIN), side: 0 };
  if (room.h > LOW || room.w < room.h) return standing;
  const ink = inkBeside(room);
  const picture = Math.min(widest, (room.w - ink) / (1 + 2 * MARGIN), room.h / (1 / SHAPES[benchmark] + 2 * MARGIN));
  if (picture <= standing.picture) return standing;
  const side = picture * (1 + 2 * MARGIN);
  return { ...middleOf(room, side + ink, picture / SHAPES[benchmark] + 2 * MARGIN * picture), picture, side };
}
/** The same for a slip: nothing on it but ink. */
const slipIn = (room: Rect, widest: number): Held => {
  const w = Math.min(room.w, widest);
  return { ...middleOf(room, w, Math.min(room.h, Math.max(0.42 * w, 120))), picture: 0, side: 0 };
};
const middleOf = ({ x, y, w: wide, h: tall }: Rect, w: number, h: number): Rect => ({ x: x + (wide - w) / 2, y: y + (tall - h) / 2, w, h });

const HEAPS = GROUPS.map((benchmark): Heap => {
  const own = olderRuns.filter(run => run.benchmark === benchmark);
  return { benchmark, prints: own.filter(({ thumb }) => thumb).map(wordsOf), slips: own.filter(({ thumb }) => !thumb).map(wordsOf) };
});

/** Its focal length in px, and the model in its units: how high the table is under it, and how far its rings reach. */
interface Lens {
  focal: number;
  floor: number;
  reach: number;
}
/** The last answer: the photos ask again on every frame. */
let known: { asked: string; laid: ReturnType<typeof lay> } | null = null;
/** Everything on the table seen from above. */
export function layTable({ width, height, column }: Layout, free: Rect, lens: Lens) {
  const asked = [width, height, column.x, column.y, free.x, free.y, free.w, free.h, lens.focal].join();
  if (known?.asked !== asked) known = { asked, laid: lay(width, height, column, free, lens) };
  return known.laid;
}
function lay(width: number, height: number, column: Rect, free: Rect, lens: Lens) {
  const beside = free.x > 0.08 * width;
  const u = Math.min(width / 100, height / 54);
  const edge = beside ? column.x : Math.max(0.036 * width, 14);
  const left = beside ? free.x + 2.2 * u : edge;
  const top = free.y + (beside ? 1.5 * u : 4);
  const room = { unit: u, x: left, y: top, w: width - edge - left, h: free.y + free.h - top - (beside ? Math.max(1.8 * u, 8) : 6) };
  const hand = beside ? { x: room.x, y: room.y + 0.02 * room.h, w: room.w, h: 0.96 * room.h } : { x: 12, y: free.y + 8, w: width - 24, h: free.h - 16 };

  // The rings are closer to the lens than the table: larger, and pushed away from the middle of the page.
  const wide = beside ? Math.min(free.x - column.x, column.y - free.y - 3 * u) : 0.95 * width;
  const scale = wide / (2 * lens.reach + (-lens.floor * wide) / lens.focal);
  const nearer = 1 / (1 + (lens.floor * scale) / lens.focal);
  const middle = beside ? { x: column.x + (free.x - column.x) / 2, y: free.y + Math.max(1.2 * u + wide / 2, 0.47 * (column.y - free.y)) } : { x: -wide / 2 - 5, y: free.y + 0.42 * free.h };
  return {
    deal: dealTable(room, HEAPS, beside, edge),
    /** A print in the hand, for each group, and a slip. */
    held: GROUPS.map(benchmark => heldIn(hand, benchmark, LARGEST[benchmark])),
    bare: slipIn(hand, SLIP),
    /** px of the page over the foot of the model, and px per unit on the table. */
    foot: { x: width / 2 + (middle.x - width / 2) / nearer, y: height / 2 + (middle.y - height / 2) / nearer, scale }
  };
}
