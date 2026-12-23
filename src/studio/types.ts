import type { Place, State } from '../state/store';

/** What the engine needs to know from the store. */
export type View = Pick<State, 'place' | 'game' | 'author' | 'other' | 'body' | 'scene' | 'prompt' | 'older'>;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Sizes in px of the page. */
export interface Layout {
  width: number;
  height: number;
  /** What the blocks of the page leave uncovered: the engine frames the subject of the place inside it. */
  free: Rect;
}

/** A piece of the model, under the pointer or under the focus of an HTML control that stands for it. */
export type Target =
  | { kind: 'wedge'; index: number }
  | { kind: 'ring'; index: number; photo?: number }
  | { kind: 'planet' }
  | { kind: 'crank' }
  | { kind: 'drawer' }
  /** The table and the backdrop: a hand on them moves the light. */
  | { kind: 'table' };

/** The four parts the menu leads to. The model answers to the one in focus at the start. */
export type Section = Extract<Place, 'racing' | 'orbitarium' | 'prompts' | 'archive'>;

/** Everything the HTML places by itself. One object, rewritten every frame: copy what you keep. */
export interface Frame {
  /** Racing rows: label anchor (left edge, vertical middle) and height of the photos there. */
  rows: { x: number; y: number; h: number }[];
  /** Middle of each wedge on screen. `facing`: 1 towards the camera, 0 or less out of sight. */
  wedges: { x: number; y: number; facing: number }[];
  /** Globe on screen. */
  globe: { x: number; y: number; r: number };
  /** Box around the rings. */
  rings: Rect;
  /** Grip of the crank. */
  crank: { x: number; y: number };
  /** Photo in front of the elected row, where the large print comes from. */
  front: Rect;
  /** Position of the rings, 0 to 40, the photo in front and its zone. */
  lap: number;
  photo: number;
  zone: number;
  /** How far the open planet was turned, in whole degrees. */
  spin: { turn: number; tilt: number };
  /** The sun, in degrees: around the table and over it. `shadow`: unit vector on screen along which paper casts its shadow. */
  light: { around: number; height: number; shadow: { x: number; y: number } };
}

export type StudioEvent =
  | { type: 'go'; place: Section }
  | { type: 'open-game'; game: number }
  | { type: 'open-author'; author: number }
  | { type: 'elect'; game: number }
  | { type: 'author'; author: number }
  | { type: 'zone'; zone: number }
  /** The rings were turned while a lap is being heard: where the sound goes, 0 to 1. */
  | { type: 'seek'; fraction: number }
  /** A piece is being dragged. `null`: the hand let go. */
  | { type: 'drag'; piece: 'globe' | 'rings' | 'crank' | 'light' | 'planet' | null }
  /** The pointer is over a piece that opens something, and where. */
  | { type: 'hover'; target: Target | null; x: number; y: number }
  /** The 3D studio is drawing (true) or the still one takes over (false). */
  | { type: 'live'; on: boolean };

/** The entry. All from 0 to 1. */
export interface EntryPose {
  /** 0: camera straight above the model. 1: the place of the visitor. */
  descent: number;
  /** 0: the model is not there yet, only the table. */
  model: number;
  /** 0: the table in the shade. 1: the sun is on and in its place. */
  sun: number;
}

export interface Studio {
  readonly live: boolean;
  update(view: View, layout: Layout): void;
  /** Resolves when the studio can draw its first full frame. */
  load(): Promise<void>;
  /** Pose of the entry, or null when the studio is on its own. */
  enter(pose: EntryPose | null): void;
  /** Menu item in focus at the start: its piece answers. */
  hint(section: Section | null): void;
  /** An HTML control that stands for a piece is under the pointer or in focus. */
  point(target: Target | null): void;
  turnGlobe(steps: number): void;
  turnRings(photos: number): void;
  turnToZone(zone: number): void;
  turnCrank(steps: number): void;
  /** Adds degrees around the table and over it. The studio keeps the lamp where its shadows are believable. */
  moveLight(around: number, height: number): void;
  resetLight(): void;
  turnPlanet(turn: number, tilt: number): void;
  resetPlanet(): void;
  /** Lap fraction being heard, or null: the rings follow the sound. */
  follow(fraction: number | null): void;
  dispose(): void;
}

export interface StudioOptions {
  canvas: HTMLCanvasElement;
  view: View;
  layout: Layout;
  onEvent(event: StudioEvent): void;
  onFrame(frame: Frame): void;
}
