import { useSyncExternalStore } from 'react';
import type { Spot } from '../../studio/places/spots';
import type { Laid } from './photos';

/** What the engine of the still version tells its room, besides the frame that the whole page follows. */
interface Room {
  /** The photo of the place, and where it lies on the page. */
  photo: string;
  laid: Laid;
  /** Position in the lap, and the photo it stops at. */
  lap: number;
  stop: number;
  /** The window, and where the large prints of an open game are held in it: `way` is how far a print goes to leave it. */
  page: { width: number; height: number };
  held: { spot: Spot; way: number }[];
  /** A large print in the hand: how far it was pulled, over its way out of the window. To the left the next one comes. */
  pull: number | null;
  /** The open planet, turned and tilted by the hand, in radians. */
  turn: number;
  tilt: number;
  /** Something is in the hand, or still running on. */
  moving: boolean;
}

let room: Room = { photo: '', laid: { k: 1, x: 0, y: 0 }, lap: 0, stop: 0, page: { width: 0, height: 0 }, held: [], pull: null, turn: 0, tilt: 0, moving: false };
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const getRoom = () => room;
/** Called on every frame. Only another photo is news for React: the rest is read by whoever follows the frames. */
export function setRoom(next: Room) {
  const other = next.photo !== room.photo;
  room = next;
  if (other) listeners.forEach(listener => listener());
}
export const usePhoto = () => useSyncExternalStore(subscribe, () => room.photo);

/** The engine wants the pointer over the room, and one of the two is there first. */
type Attach = (element: HTMLElement) => () => void;
let attach: Attach | null = null;
let floor: HTMLElement | null = null;
let leave: (() => void) | null = null;
function join() {
  leave?.();
  leave = attach && floor ? attach(floor) : null;
}
export function setHands(next: Attach | null) {
  attach = next;
  join();
}
export function setFloor(next: HTMLElement | null) {
  floor = next;
  join();
}
