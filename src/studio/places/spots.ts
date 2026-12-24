import { mix, RAD } from '../../lib/math';
import type { Rect } from '../types';

// Measures that the page or the still version share with the studio: where the large prints of an open game go, how much the
// names over an open planet take of the page, how far the lamp goes. No three.js here.

/** px over an open planet for the names of two authors: their letters, as in author.css, and the air around them. */
export const namesOver = ({ width, height }: { width: number; height: number }) => 1.2 * Math.max(16, 1.6 * Math.min(width / 100, height / 54)) + 20;

/** Degrees that the lamp may go around the table and over it. Past these most of the globe that the visitor sees would be in
 *  the dark, or the backdrop behind the text. */
export const LIMITS = { around: [-88, 50], height: [30, 70] } as const;

export interface Spot {
  x: number;
  y: number;
  w: number;
}

/** A large print: its cream margin as a share of its width, and how it is held, in radians: a little to the lamp and with its
 *  top away. */
export const MARGIN = 0.015;
export const TILT = { side: -3.2 * RAD, back: -2 * RAD };
/** Its height over its width. */
export const TALL = 9 / 16 + 2 * MARGIN * (7 / 16);
/** How each one lies in the pile: turn in radians, and out of the middle by a share of its width. Nobody squares a pile. */
export const LIES: [turn: number, x: number, y: number][] = [
  [-0.55 * RAD, 0, 0],
  [1.15 * RAD, 0.004, -0.004],
  [-1.7 * RAD, -0.005, 0.002],
  [0.6 * RAD, 0.003, 0.004],
  [1.9 * RAD, -0.002, -0.005]
];

/** Width over height of what a print takes, with a corner up by the most that one lies turned. */
const SHAPE = 1 / (TALL + Math.sin(1.9 * RAD));
/** px under each print for the name that hangs from it, while there are two (.print-name in race.css). */
const NAME = 24;

/** One large print in the middle of the free window, or two as large as they fit, one lower than the other. */
export function spotsIn({ x, y, w, h }: Rect): { one: Spot; two: [Spot, Spot] } {
  const [cx, cy] = [x + w / 2, y + h / 2];
  const fit = (across: number, down: number) => Math.min(across, Math.max(30, down * 0.97) * SHAPE);
  const beside = fit(w * 0.47, h - NAME);
  const over = fit(w * 0.92, h / 2 - NAME);
  const middle = (part: number) => y + (h * part) / 2 - NAME / 2;
  const pair: [Spot, Spot] =
    beside > over
      ? [{ x: x + w * 0.25, y: middle(1), w: beside }, { x: x + w * 0.75, y: middle(1), w: beside }]
      : [
          { x: x + w * 0.02 + over / 2, y: middle(0.5), w: over },
          { x: x + w * 0.98 - over / 2, y: middle(1.5), w: over }
        ];
  return { one: { x: cx, y: cy, w: fit(w * 0.95, h) }, two: pair };
}

/** How the two sheets of the prompts are held. Degrees of the one in front and of the one behind it. */
const TURNS = [0.6, -1.1];
/** How much of the one behind shows over the one in front, where its name is: px, the same as `--peek` in prompts.css. */
export const peekOf = ({ width, height }: { width: number; height: number }) => Math.max(44, 3.6 * Math.min(width / 100, height / 54));
/** How far it is to the right, in peeks. */
const ASIDE = 0.45;
/** To take one from behind, each goes to its side by so much of its width, until they do not touch. */
const APART = [-0.45, 0.67];
/** px from its place and degrees of a sheet, `behind` from 0 to 1: in between while they change places. `w`: its width. */
export const sheetAt = (i: number, behind: number, w: number, peek: number) => ({
  x: behind * ASIDE * peek + APART[i % 2] * w * Math.sin(Math.PI * behind) ** 0.9,
  y: -behind * peek,
  turn: mix(TURNS[0], TURNS[1], behind)
});
