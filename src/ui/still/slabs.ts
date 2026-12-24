import { olderRuns, promptKeys } from '../../data/archive';
import { clamp01, mix, RAD, smooth, type Spring } from '../../lib/math';
import { peekOf, sheetAt } from '../../studio/places/spots';
import { ASTRAY, GROUPS, headOf, scatter, TURN, type layTable } from '../../studio/places/table';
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

/** `behind`: 0 for the sheet in front, 1 for the other one, and in between while they change places. */
export function writeSheets(frame: Frame, layout: Layout, behind: Spring[], there: number) {
  const { x, y, w, h } = layout.column;
  const peek = peekOf(layout);
  promptKeys.forEach((_, i) => {
    const at = sheetAt(i, clamp01(behind[i].x), w, peek);
    writeSlab(frame.sheets[i], x + w / 2 + at.x, y + h / 2 + at.y, w, h, -at.turn * RAD, there);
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
    print.part = deal.groups[group].parts[n];
    Object.assign(print.small, { w: spot.w, h: spot.h });
    Object.assign(print.large, { w: hand.w, h: hand.h, picture: hand.picture, side: hand.side });
    if (picked.x > most) [top, most] = [index, picked.x];
  }
  frame.olderOnTop = top;
  deal.groups.forEach((own, k) => {
    const head = headOf(own, deal, slide);
    const x = head.x - slide * deal.pitch;
    Object.assign(frame.piles[k], { title: { x, y: own.title.y }, end: { x, y: own.end }, first: own.first, there: head.there });
  });
  frame.pitch = deal.pitch;
  frame.parts = deal.parts;
  frame.part = slide;
}
