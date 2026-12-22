import { AUTHORS, GAMES } from './geometry';
import { mod, settle, spring, stepSpring, type Spring } from './math';
import type { Target, View } from './types';

/** Every part that moves by hand or answers to the pointer. */
export interface Rig {
  /** All the springs below. */
  springs: Spring[];
  /** Photo in front, 0 to 40, without limit: it counts laps. */
  lap: Spring;
  /** Author in front, without limit. */
  globe: Spring;
  /** Each ring follows the lap with a delay of its own… */
  trail: Float64Array;
  /** …which grows with the distance to the ring that pulls the others. */
  lead: number;
  ringLift: Spring[];
  wedgeLift: Spring[];
  /** Pointed row; one more for the room of the next game. */
  grow: Spring[];
  /** Open row: only the front photo stays lit. */
  focus: Spring[];
  /** Comparing: the neighbours light up too, to show the stretch. */
  lit: Spring;
  swell: Spring;
  sway: Spring;
  peekX: Spring;
  peekY: Spring;
  /** Position in the list of fixed scenes, and how much they replace the lap in the open row. */
  scene: Spring;
  scenes: Spring;
}

const START = 15;
const list = (length: number, speed: number) => Array.from({ length }, () => spring(0, speed));

export function createRig(): Rig {
  const single = {
    lap: spring(START, 5.5),
    globe: spring(0, 7),
    lit: spring(0, 9),
    swell: spring(0, 14),
    sway: spring(0, 9),
    peekX: spring(0, 5),
    peekY: spring(0, 5),
    scene: spring(0, 9),
    scenes: spring(0, 9)
  };
  const lists = { ringLift: list(GAMES, 16), wedgeLift: list(AUTHORS, 12), grow: list(GAMES + 1, 14), focus: list(GAMES, 9) };
  return {
    ...single,
    ...lists,
    springs: [...Object.values(single), ...Object.values(lists).flat()],
    trail: new Float64Array(GAMES).fill(START),
    lead: 0
  };
}

/** The author on the dome right now, which a turning globe crosses one by one. */
export const authorInFront = (rig: Rig) => mod(Math.round(rig.globe.x), AUTHORS);

/** Sets the targets that depend on the place and on what is under the pointer. */
export function aimRig(rig: Rig, view: View, hover: Target | null, sway: number) {
  const { place } = view;
  const race = place === 'race';
  const lapHover = hover?.kind === 'ring' || hover?.kind === 'row' ? hover.index : -1;
  for (let i = 0; i < GAMES; i++) {
    const open = race && (i === view.game || i === view.other);
    rig.focus[i].target = open ? 1 : 0;
    rig.ringLift[i].target = open || i === lapHover ? 1 : 0;
    rig.grow[i].target = place === 'racing' ? +(i === view.game) : +(!race && i === lapHover);
  }
  const front = authorInFront(rig);
  const space = place === 'orbitarium' || place === 'author';
  for (let i = 0; i < AUTHORS; i++) {
    const elected = i === front ? (space ? 0.7 : hover?.kind === 'planet' ? 0.3 : 0) : 0;
    rig.wedgeLift[i].target = elected + (hover?.kind === 'wedge' && hover.index === i ? 0.3 : 0);
  }
  rig.lit.target = race && view.other !== null ? 1 : 0;
  rig.scenes.target = race && view.scene !== null ? 1 : 0;
  rig.swell.target = hover?.kind === 'planet' ? 1 : 0;
  rig.sway.target = sway;
}

/** Advances everything but the axis in the hand. Says whether something still moves. */
export function stepRig(rig: Rig, dt: number, held: Spring | null, calm: boolean): boolean {
  let moving = false;
  for (const part of rig.springs) {
    if (part === held) continue;
    if (calm) settle(part);
    else if (stepSpring(part, dt)) moving = true;
  }
  // The other rings come after the one that was taken, like parts that drag each other.
  for (let i = 0; i < GAMES; i++) {
    const d = rig.lap.x - rig.trail[i];
    if (calm || Math.abs(d) < 5e-4) rig.trail[i] = rig.lap.x;
    else {
      rig.trail[i] += d * (1 - Math.exp(-dt * Math.max(9, 34 - 5 * Math.abs(i - rig.lead))));
      moving = true;
    }
  }
  return moving;
}

export function settleRig(rig: Rig) {
  rig.springs.forEach(settle);
  rig.trail.fill(rig.lap.x);
}
