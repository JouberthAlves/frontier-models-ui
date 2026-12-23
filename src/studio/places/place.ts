import type { Group, Vector3 } from 'three';
import type { Spring } from '../../lib/math';
import type { Place } from '../../state/store';
import type { Camera } from '../camera';
import type { Grip } from '../hand';
import type { Lamp, LightUniforms } from '../lamp';
import type { Materials } from '../materials';
import type { Model } from '../model';
import type { Paper } from '../paper';
import type { Offer } from '../pick';
import type { Pictures } from '../pictures';
import type { Pose } from '../pose';
import type { Rig } from '../rig';
import type { Sheets } from '../sheets';
import type { Shot } from '../shots';
import type { Frame, Layout, Piece, Section, StudioEvent, Target, View } from '../types';

/** What the studio lends to every place. One object for the whole visit. */
export interface Kit {
  /** What the page shows and how large it is, now. */
  readonly view: View;
  readonly layout: Layout;
  /** Pose of the shared pieces in this frame. Read it in `arrange` and `write`; change it only in `pose`. */
  readonly pose: Pose;
  readonly camera: Camera;
  readonly lamp: Lamp;
  /** Globe, rings and crank as the hand moves them. */
  readonly rig: Rig;
  readonly model: Model;
  readonly materials: Materials;
  /** Uniforms that every surface shares, with the casters of `glsl/extras.ts` (cup, flat rings). */
  readonly light: LightUniforms;
  readonly pictures: Pictures;
  /** The photos of the rings, in the size they are seen. */
  readonly sheets: Sheets;
  /** A weight that follows a target. The studio moves it: set `target`, read `x`. */
  spring(x: number, speed: number): Spring;
  /** A paper with its picture and its shadow. */
  paper(): Paper;
  /** Brings a uniform from 0 to 1 in a moment: a late picture comes up instead of popping. */
  show(appear: { value: number }): void;
  /** How much a place is there, from 0 to 1, and where its camera stands. */
  amount(place: Place): number;
  shot(place: Place, layout?: Layout): Shot;
  /** `prefers-reduced-motion`, or no 3D: springs and journeys arrive at once. Nothing may move by time alone. */
  reduced(): boolean;
  /** Draws again, for a change that did not come through the page, the hand or a spring. */
  wake(): void;
  emit(event: StudioEvent): void;
}

/**
 * One place of the site, as the studio sees it. Everything is optional but the shot. `amount` is always how much the
 * place is there, from 0 to 1: during a journey two of them cross, forwards or back, and the pictures of 0 and of 1
 * must be exactly "I am not here" and "I am the only one here".
 *
 * Each frame, for every place that is there: `step`, `pose`, then the camera, `arrange`, the picture, and `write`.
 */
export interface StudioPlace {
  /** The place this one stands on: it stays there while this one is open (a game over the stands). */
  readonly on?: Place;
  /** The opening, which is drawn with the plain set of shaders. */
  readonly plain?: boolean;
  /** The model turns by itself when nobody touches it. */
  readonly idles?: boolean;
  /** Pieces of its own among the others. Out of the picture while the place is at 0. */
  readonly root?: Group;
  /** Pieces held in front of the camera: drawn last, and never out of focus. */
  readonly front?: Group;

  /** Where the camera stands. Asked every frame, so it may answer to springs. */
  shot(layout: Layout, view: View): Shot;
  /** Where the camera of the entry comes from. */
  entry?(layout: Layout): Shot;

  /** The page has this view now. `before` is null when the visitor just came in. */
  update?(view: View, before: View | null): void;
  /** The visitor went somewhere else; the place is still in the picture for a second. */
  leave?(): void;

  /** Moves by time what no spring moves. Says whether it goes on. */
  step?(dt: number, amount: number): boolean;
  /** What it does to the shared pieces, over the rest pose and the places before it. */
  pose?(pose: Pose, amount: number): void;
  /** Puts its own pieces in place: pose and camera are the ones of this frame. */
  arrange?(amount: number): void;
  /** How far out of focus everything but `front` is, from 0 to 1. */
  blur?(amount: number): number;
  /** Writes what the page asked for in Frame. Called with 0 too, once, when it leaves. */
  write?(frame: Frame, amount: number): void;

  /** Pieces of its own under the pointer, with their distance from the lens. Only for the current place. */
  pick?(eye: Vector3, ray: Vector3, offer: Offer): void;
  click?(target: Target): void;
  /** A grip of its own for a piece, or null for the usual one. */
  grab?(target: Target, x: number, y: number): Grip | null;
  /** What the pointer, or the focus of a control, is over now. */
  point?(target: Target | null): void;
  /** A piece was let go and is running on. */
  released?(piece: Piece): void;
  hint?(section: Section | null): void;
  /** The planet for the keyboard: degrees to each side and towards the visitor. */
  turnPlanet?(turn: number, tilt: number): void;
  resetPlanet?(): void;
  /** Brings a part of a table that does not fit in the picture. */
  slide?(part: number): void;

  /** Brings what it needs to open well. Called when the visitor points at the way there, and when he comes: often, so
   *  asking again has to be free. The studio compiles `root` and `front` by itself. */
  prepare?(): Promise<void>;
  dispose?(): void;
}

export type PlaceMaker = (kit: Kit) => StudioPlace;
