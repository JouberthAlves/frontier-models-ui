import { olderRuns, promptKeys } from '../../data/archive';
import { clamp01, mix, RAD, smooth, type Spring } from '../../lib/math';
import { ASTRAY, GROUPS, scatter, TURN, type layTable } from '../../studio/places/table';
import type { Frame, Layout, Slab } from '../../studio/types';

// Where the papers of the prompts and of the archive lie on the page, as the 3D studio lays them.

/** A paper by its middle, its size and its turn, in radians, clockwise. */
function writeSlab(out: Slab, x: number, y: number, w: number, h: number, turn: number, there = 1) {
  const [c, s] = [Math.cos(turn) / 2, Math.sin(turn) / 2];
  Object.assign(out, { x, y, w, h, turn, there });
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], i) => {
    out.corners[2 * i] = x + a * w * c - b * h * s;
    out.corners[2 * i + 1] = y + a * w * s + b * h * c;
  });
}

/** The same numbers as in studio/places/prompts.ts. */
const TURNS = [0.6, -1.1];
const ASIDE = 0.45;
const APART = [-0.45, 0.67];
export const peekOf = ({ width, height }: Layout) => Math.max(44, 3.6 * Math.min(width / 100, height / 54));

/** `behind`: 0 for the sheet in front, 1 for the other one, and in between while they change places. */
export function writeSheets(frame: Frame, layout: Layout, behind: Spring[], there: number) {
  const { x, y, w, h } = layout.column;
  const peek = peekOf(layout);
  promptKeys.forEach((_, i) => {
    const b = clamp01(behind[i].x);
    const aside = b * ASIDE * peek + APART[i % 2] * w * Math.sin(Math.PI * b) ** 0.9;
    writeSlab(frame.sheets[i], x + w / 2 + aside, y + h / 2 - b * peek, w, h, -mix(TURNS[0], TURNS[1], b) * RAD, there);
  });
  frame.sheetOnTop = behind.reduce((top, { x: b }, i) => (b < behind[top].x ? i : top), 0);
}

type Table = ReturnType<typeof layTable>;
interface Lifted {
  over: Spring;
  picked: Spring;
}
/** How much larger a paper is seen under the pointer. */
const CLOSER = 0.03;

/** The old runs, one spot for each in the order of its group. */
const spots = GROUPS.flatMap((benchmark, group) =>
  olderRuns.flatMap((run, index) => (run.benchmark === benchmark ? [{ run, index, group }] : [])).map((spot, n) => ({ ...spot, n }))
);
export function writeOlder(frame: Frame, { deal, held, bare }: Table, lifted: Lifted[], slide: number, there: number) {
  let [top, most] = [-1, 0.001];
  for (const { run, index, group, n } of spots) {
    const { over, picked } = lifted[index];
    const spot = deal.groups[group].papers[n];
    const hand = run.thumb ? held[group] : bare;
    const near = smooth(picked.x);
    const [astray, along] = [scatter(index, 5) * ASTRAY.aside * spot.w, scatter(index, 6) * ASTRAY.along * spot.w];
    const grown = (from: number, to: number) => from * (to / from) ** near * (1 + CLOSER * over.x * (1 - near));
    const x = mix(spot.x + spot.w / 2 + astray - slide * deal.pitch, hand.x + hand.w / 2, near);
    const y = mix(spot.y + spot.h / 2 + along, hand.y + hand.h / 2, near);
    const turn = mix(scatter(index, 1) * TURN.table, scatter(index, 4) * TURN.hand, near);
    const print = frame.older[index];
    writeSlab(print, x, y, grown(spot.w, hand.w), grown(spot.h, hand.h), -turn * RAD, there);
    print.near = near;
    Object.assign(print.small, { w: spot.w, h: spot.h });
    Object.assign(print.large, { w: hand.w, h: hand.h });
    if (picked.x > most) [top, most] = [index, picked.x];
  }
  frame.olderOnTop = top;
  deal.groups.forEach(({ title, end }, k) => {
    Object.assign(frame.piles[k].title, { x: title.x - slide * deal.pitch, y: title.y });
    Object.assign(frame.piles[k].end, { x: title.x - slide * deal.pitch, y: end });
  });
  frame.pitch = deal.pitch;
  frame.part = slide;
}
