import type { Place, State } from '../state/store';

/** What the engine needs to know from the store. */
export type View = Pick<State, 'place' | 'game' | 'author' | 'other' | 'body' | 'scene' | 'prompt' | 'firstRow'>;

/** Sizes measured by the interface, in px of the stage. */
export interface Layout {
  width: number;
  height: number;
  /** Bottom edge of the title block. */
  header: number;
  /** Height of the console bar. */
  console: number;
  /** Height of the action strip over the console on narrow screens, 0 when there is none. */
  actions: number;
  /** Height of the author list in `orbitarium`. */
  authors: number;
  /** Projected prompt: left edge and size. */
  prompt: { x: number; w: number; h: number };
}

/** Where the floating block of the current place goes: author label (home), track data (racing),
 *  author list (orbitarium), prompt (prompts) or project list (archive). In px from each edge. */
export interface Anchor {
  left?: number;
  right?: number;
  top?: number;
  bottom?: number;
  maxWidth?: number;
}

/** A project picture of the archive, where the HTML left room for it. */
export interface Plate {
  /** `game` and `author` index the arenas, `older` indexes `olderRuns`, `slot` is room for the next one. */
  kind: 'game' | 'author' | 'older' | 'slot';
  index: number;
  round: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Scroll window of the archive and its pictures, sent again on every scroll. */
export interface ArchiveLayout {
  top: number;
  bottom: number;
  plates: Plate[];
}

/** Something under the pointer, or under the focus of an HTML control that stands for it. */
export type Target =
  | { kind: 'wedge'; index: number }
  | { kind: 'ring'; index: number }
  | { kind: 'row'; index: number; photo?: number }
  | { kind: 'planet' }
  /** The empty dome around the open planet: a hand on it turns the planet too. */
  | { kind: 'dome' }
  /** A circuit on the water. */
  | { kind: 'circuit'; index: number }
  | { kind: 'plate'; index: number };

/** What the pointer label should say. The interface writes the words. */
export interface Tip {
  kind: 'author' | 'game' | 'zone' | 'planet';
  index: number;
  x: number;
  y: number;
  touch: boolean;
}

export interface RowFrame {
  /** Label anchor: left edge and vertical middle. */
  x: number;
  y: number;
  /** Height of the row there. In the still room the rows are flat: everywhere. */
  h: number;
  /** Top of the photo at the front position. */
  top: number;
}

/** Everything the HTML places by itself. One object, rewritten every frame: copy what you keep. */
export interface Frame {
  rows: RowFrame[];
  /** Horizontal centre of the front photo. */
  frontX: number;
  planet: { x: number; y: number; size: number; alpha: number };
  /** The open planet, for its slider: how far it was turned from its photo, in whole degrees. Radius 0 when there is none to turn. */
  spin: { r: number; turn: number; tilt: number };
  /** Globe on screen, for its slider. Radius 0 in the still room. */
  globe: { x: number; y: number; r: number };
  /** Box around the rings, for their slider. */
  rings: { x: number; y: number; w: number; h: number };
  /** Drawing of the circuits: top left corner, width, presence. */
  track: { x: number; y: number; w: number; alpha: number };
  /** Ring position (0 to 40) of the elected game: the dot of its circuit. */
  lap: number;
  /** Photo in front, 0 to 39. */
  photo: number;
  /** Zone in front, 0 to 3. */
  zone: number;
  tip: Tip | null;
}

export type DomeEvent =
  | { type: 'go'; place: Extract<Place, 'racing' | 'orbitarium'> }
  | { type: 'open-game'; game: number }
  | { type: 'open-author'; author: number }
  | { type: 'elect'; game: number }
  | { type: 'author'; author: number }
  | { type: 'scene'; scene: number }
  | { type: 'zone'; zone: number }
  /** The rings were turned while a lap is being heard: where the sound goes, 0 to 1. */
  | { type: 'seek'; fraction: number }
  /** A piece is being dragged. */
  | { type: 'drag'; on: boolean }
  /** The 3D room is drawing (true) or the still room takes over (false). */
  | { type: 'live'; on: boolean };

/** Light and camera of the entry. All from 0 to 1, except `radius`. */
export interface EntryPose {
  /** 0: straight above, matching the metal plate. 1: the visitor's place. */
  drop: number;
  /** Pull back that shows the room before the descent. */
  rise: number;
  /** Daylight through the open roof. */
  day: number;
  lamp: number;
  floor: number;
  /** What the projector throws on the dome. */
  project: number;
  /** Radius in px of the outer ring drawn on the plate. */
  radius: number;
}
