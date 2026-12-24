import type { Place, State } from '../state/store';

/** What the engine needs to know from the store. */
export type View = Pick<State, 'place' | 'game' | 'author' | 'other' | 'body' | 'scene' | 'prompt' | 'older'>;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A paper on the page: its middle, its size along its own sides, and its turn in radians. HTML that lies on it takes
 *  the same numbers. */
export interface Slab {
  x: number;
  y: number;
  w: number;
  h: number;
  turn: number;
  /** Its corners as they are seen, x and y of each, from the top left one to the right and around: exact also for a paper
   *  that lies, or is on its way. */
  corners: number[];
  /** 0: not in the picture. 1: in its place, at rest. */
  there: number;
}

/** An old run on the table. `near`: 0 there, 1 in the hand of the visitor, and its size in px in both places. */
export interface Print extends Slab {
  near: number;
  /** The part of the table it is on. */
  part: number;
  small: { w: number; h: number };
  /** `picture`: how wide it is. `side`: where the ink starts if it stands beside the picture, or 0. */
  large: { w: number; h: number; picture: number; side: number };
}
/** One group of old runs on the table: where its title stands and where its last row ends, the first part of the table that
 *  it takes, and how much it is the one in the picture. */
export interface Pile {
  title: { x: number; y: number };
  end: { x: number; y: number };
  first: number;
  there: number;
}

/** Sizes in px of the page. */
export interface Layout {
  width: number;
  height: number;
  /** What the blocks of the page leave uncovered: the engine frames the subject of the place inside it. */
  free: Rect;
  /** Box of the text of the place. Where the text is on a paper, the paper goes there. */
  column: Rect;
  /** Every line of ink that lies straight on the table: the model stays out of all of them. */
  words: Rect[];
}

/** A piece of the model, under the pointer or under the focus of an HTML control that stands for it. */
export type Target =
  | { kind: 'wedge'; index: number }
  | { kind: 'ring'; index: number; photo?: number }
  | { kind: 'planet' }
  | { kind: 'crank' }
  | { kind: 'drawer' }
  /** The large print of an open game; 1 is the one it is compared with. */
  | { kind: 'print'; index: number }
  /** A sheet of the prompts, by its place in `promptKeys`. */
  | { kind: 'sheet'; index: number }
  /** An old run on the table, by its place in `olderRuns`. */
  | { kind: 'older'; index: number }
  /** The table and the backdrop: a hand on them moves the light. */
  | { kind: 'table' };

/** What the page hears that is in the hand. */
export type Piece = 'globe' | 'rings' | 'crank' | 'drawer' | 'light' | 'planet' | 'print';

/** The four parts the menu leads to. The model answers to the one in focus at the start. */
export type Section = Extract<Place, 'racing' | 'orbitarium' | 'prompts' | 'archive'>;

/** Everything the HTML places by itself. One object, rewritten every frame: copy what you keep. */
export interface Frame {
  /** How much each place is there, from 0 to 1: what belongs to a place comes and goes with it. */
  there: Record<Place, number>;
  /** Racing rows: where the ledge starts, middle of its edge, its slope there in radians, the height of the photos on it
   *  and how much the row stands: a small window lays the others down. `photo`: the middle of its photo in front. */
  rows: { x: number; y: number; turn: number; h: number; there: number; photo: { x: number; y: number } }[];
  /** The wedge in front: the one that a turn of the globe counts from. */
  wedge: number;
  /** Globe on screen. */
  globe: { x: number; y: number; r: number };
  /** Box around the rings. */
  rings: Rect;
  /** Grip of the crank. */
  crank: { x: number; y: number };
  /** Box around the black base, the top end of the axis over the globe, and the front of the drawer. */
  base: Rect;
  axis: { x: number; y: number };
  drawer: { x: number; y: number };
  /** Photo in front of the elected row, where the large print comes from. */
  front: Rect;
  /** The large print of the open game, and the one beside it while comparing. */
  prints: Slab[];
  /** The sheets of the prompts, in the order of `promptKeys`. */
  sheets: Slab[];
  /** The one that lies over the other, while they change places too. */
  sheetOnTop: number;
  /** The old runs on the table, in the order of `olderRuns`. */
  older: Print[];
  /** The one that lies over the others, or -1. */
  olderOnTop: number;
  /** Racing and Orbitarium. */
  piles: Pile[];
  /** Px from one part of the table to the next where not all of the old runs are in the picture, or 0; how many parts there
   *  are, and the one in the picture: in between while the table slides. */
  pitch: number;
  parts: number;
  part: number;
  /** Position of the rings, 0 to 40, the photo in front and its zone. */
  lap: number;
  photo: number;
  /** The photo they are going to: a key or a button counts from there, however fast it is pressed. */
  stop: number;
  zone: number;
  /** Highest px of the open planet, with its rings. */
  crown: number;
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
  | { type: 'prompt'; prompt: number }
  /** An old run was picked from the table, or put back. */
  | { type: 'older'; older: number | null }
  /** A fixed scene was put aside: the print shows the lap again. */
  | { type: 'scene'; scene: number | null }
  /** The rings were turned while a lap is being heard: where the sound goes, 0 to 1. */
  | { type: 'seek'; fraction: number }
  /** A piece is being dragged. `null`: the hand let go. */
  | { type: 'drag'; piece: Piece | null }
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
  /** It can draw, with the pictures that came. */
  readonly ready: boolean;
  update(view: View, layout: Layout): void;
  /** Resolves when the studio can draw its first full frame, with every picture it needs. */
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
  /** Where the table has more than fits: brings a part of it, counted from the left (`Frame.parts`). */
  slide(part: number): void;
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
