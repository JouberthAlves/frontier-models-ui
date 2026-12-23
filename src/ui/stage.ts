import { useSyncExternalStore } from 'react';
import { onStudioEvent } from '../state/studioEvents';
import { getState } from '../state/store';
import { createStudio } from '../studio/studio';
import type { Frame, Layout, Studio, StudioEvent } from '../studio/types';

// The only door between the page and the engine. There is one studio for the whole visit: the page opens it
// once, and any component follows its frames, hears its events or points at its pieces.
let studio: Studio | null = null;
let live = false;
let last: Frame | null = null;
const followers = new Set<(frame: Frame) => void>();
const listeners = new Set<(event: StudioEvent) => void>();
const liveListeners = new Set<() => void>();

export const stage = {
  /** Null only before the page opens the studio. */
  get studio() {
    return studio;
  },
  open(canvas: HTMLCanvasElement, layout: Layout): Studio {
    studio = createStudio({
      canvas,
      view: getState(),
      layout,
      onEvent(event) {
        if (event.type === 'live') {
          live = event.on;
          liveListeners.forEach(listener => listener());
        } else if (event.type === 'drag') document.body.classList.toggle('is-dragging', event.piece !== null);
        else if (event.type === 'hover') canvas.classList.toggle('is-over-piece', event.target !== null && event.target.kind !== 'table');
        onStudioEvent(event);
        listeners.forEach(listener => listener(event));
      },
      onFrame(frame) {
        last = frame;
        followers.forEach(follower => follower(frame));
      }
    });
    return studio;
  },
  /** Calls back on every frame, starting with the last one. Write to refs, not to state. */
  follow(follower: (frame: Frame) => void): () => void {
    followers.add(follower);
    if (last) follower(last);
    return () => {
      followers.delete(follower);
    };
  },
  listen(listener: (event: StudioEvent) => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }
};

/** True while the 3D studio draws. */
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
