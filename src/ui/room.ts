import { useEffect, useState, useSyncExternalStore, type FocusEvent, type PointerEvent } from 'react';
import { createDome, type Dome } from '../dome/dome';
import type { Frame, Layout, Target } from '../dome/types';
import { onDomeEvent } from '../state/domeEvents';
import { getState } from '../state/store';

// The engine as the interface sees it. There is one room for the whole visit: the page opens it once,
// and any component follows its frames or points at its pieces.
let dome: Dome | null = null;
let live = false;
let last: Frame | null = null;
const followers = new Set<(frame: Frame) => void>();
const liveListeners = new Set<() => void>();

function setLive(on: boolean) {
  live = on;
  liveListeners.forEach(listener => listener());
}

export const room = {
  /** Null only before the page opens the room. */
  get dome() {
    return dome;
  },
  open(canvas: HTMLCanvasElement, layout: Layout): Dome {
    dome = createDome({
      canvas,
      view: getState(),
      layout,
      onEvent(event) {
        if (event.type === 'drag') document.body.classList.toggle('is-dragging', event.on);
        else if (event.type === 'live') setLive(event.on);
        else onDomeEvent(event);
      },
      onFrame(frame) {
        last = frame;
        followers.forEach(follower => follower(frame));
      }
    });
    return dome;
  },
  /** Calls back on every frame, starting with the last one. Write to refs, not to state. */
  follow(follower: (frame: Frame) => void): () => void {
    followers.add(follower);
    if (last) follower(last);
    return () => {
      followers.delete(follower);
    };
  }
};

/** True while the 3D room draws. False: the still room. */
export const useLive = () =>
  useSyncExternalStore(
    listener => {
      liveListeners.add(listener);
      return () => {
        liveListeners.delete(listener);
      };
    },
    () => live
  );

/** Numbers of the frame as state, for the still room: renders only when one of them changes.
 *  `pick` must be a constant of the module. */
export function useFrameNumbers(pick: (frame: Frame) => number[]): number[] | null {
  const [numbers, setNumbers] = useState<number[] | null>(null);
  useEffect(
    () =>
      room.follow(frame => {
        const next = pick(frame);
        setNumbers(old => (old?.every((value, i) => value === next[i]) ? old : next));
      }),
    [pick]
  );
  return numbers;
}

/** Handlers for a control that stands for a piece of the room: the piece answers to the mouse and to the keyboard focus. */
export const standsFor = (target: Target) => ({
  onPointerEnter: (event: PointerEvent) => {
    if (event.pointerType === 'mouse') dome?.point(target);
  },
  onPointerLeave: () => dome?.point(null),
  onFocus: (event: FocusEvent) => {
    if (event.currentTarget.matches(':focus-visible')) dome?.point(target);
  },
  onBlur: () => dome?.point(null)
});
