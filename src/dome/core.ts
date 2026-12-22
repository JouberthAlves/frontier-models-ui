import type { Row } from './band';
import type { Shot } from './framing';
import type { Spring } from './math';
import type { Rig } from './rig';
import type { Spin } from './spin';
import type { ArchiveLayout, EntryPose, Layout, Target, View } from './types';

/** The piece in the hand. */
export interface Hand {
  target: Target;
  pointer: number;
  touch: boolean;
  /** Axis it turns, and where it is, in its own units, for a hand at `x` px. Null: the open planet, which turns both ways. */
  axis: Spring | null;
  unitsAt: (x: number) => number;
  /** `axis.x - unitsAt(x)`, constant: the point that was taken stays under the hand. */
  held: number;
  /** Photos between the front one and the point that was taken, to the right. */
  along: number;
  /** Where the ring was taken, -1 to 1: it sways to that side. */
  side: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  time: number;
  /** Axis units per second. */
  speed: number;
  moved: boolean;
}

/** What the engine is showing. Written by the controller, read by the 3D room and by the input. */
export interface Core {
  view: View;
  layout: Layout;
  shot: Shot;
  rows: Row[];
  rig: Rig;
  spin: Spin;
  hand: Hand | null;
  hover: Target | null;
  archive: ArchiveLayout | null;
  /** Null once the entry is over. */
  pose: EntryPose | null;
  /** The visitor did something in the last seconds: the water breathes. */
  stirred: boolean;
  /** Reduced motion: everything changes by fades. */
  calm: boolean;
}
