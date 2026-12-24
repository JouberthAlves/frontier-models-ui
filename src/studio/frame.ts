import { olderRuns, promptKeys, racingArena } from '../data/archive';
import type { Place } from '../state/store';
import type { Frame, Slab } from './types';

// Apart from `report.ts`, which needs three.js: the still version (src/ui/still) fills the same frame without it.

const slab = (): Slab => ({ x: 0, y: 0, w: 0, h: 0, turn: 0, corners: Array<number>(8).fill(0), there: 0 });
const list = <T>(length: number, make: () => T): T[] => Array.from({ length }, make);

export const createFrame = (places: Place[]): Frame => ({
  there: Object.fromEntries(places.map(place => [place, 0])) as Record<Place, number>,
  rows: racingArena.map(() => ({ x: 0, y: 0, turn: 0, h: 0, there: 0, photo: { x: 0, y: 0 } })),
  wedge: 0,
  globe: { x: 0, y: 0, r: 0 },
  rings: { x: 0, y: 0, w: 0, h: 0 },
  crank: { x: 0, y: 0 },
  base: { x: 0, y: 0, w: 0, h: 0 },
  axis: { x: 0, y: 0 },
  drawer: { x: 0, y: 0 },
  front: { x: 0, y: 0, w: 0, h: 0 },
  prints: list(2, slab),
  sheets: list(promptKeys.length, slab),
  sheetOnTop: 0,
  older: list(olderRuns.length, () => ({ ...slab(), near: 0, part: 0, small: { w: 0, h: 0 }, large: { w: 0, h: 0, picture: 0, side: 0 } })),
  olderOnTop: -1,
  piles: list(2, () => ({ title: { x: 0, y: 0 }, end: { x: 0, y: 0 }, first: 0, there: 0 })),
  pitch: 0,
  parts: 1,
  part: 0,
  lap: 0,
  photo: 0,
  stop: 0,
  zone: 0,
  crown: 0,
  spin: { turn: 0, tilt: 0 },
  light: { around: 0, height: 0, shadow: { x: 0, y: 0 } }
});
