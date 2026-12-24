import { studioCode } from '../entry/studioCode';
import { insist } from '../lib/images';
import { onStudioEvent } from '../state/studioEvents';
import { getState } from '../state/store';
import { becomeStill, getVersion, useVersion } from '../state/version';
import type { Frame, Layout, Studio, StudioEvent, StudioOptions } from '../studio/types';

// The only door between the page and the engine. There is one studio for the whole visit: the page opens it
// once, and any component follows its frames, hears its events or points at its pieces.
let studio: Studio | null = null;
let last: Frame | null = null;
const followers = new Set<(frame: Frame) => void>();
const listeners = new Set<(event: StudioEvent) => void>();

/** Each version downloads only its own engine: three.js is never asked for where the photos do. `options` are asked for once
 *  the code is here: by then the visitor may be in another place, in another window. */
const engine = async (options: () => StudioOptions): Promise<Studio> => {
  const code = getVersion() === '3d' ? await studioCode() : null;
  if (code) return code.createStudio(options());
  // The 3D one could not be downloaded.
  becomeStill();
  const photos = await insist(() => import('./still/engine'));
  if (!photos) throw new Error('No engine for the studio');
  return photos.createStill(options());
};

export const stage = {
  /** Null until the engine is here. */
  get studio() {
    return studio;
  },
  /** The photo that the rings are going to. */
  get stop() {
    return last?.stop ?? 0;
  },
  /** `measure`: the page as it is when the engine arrives, and again if the photos have to take over. */
  async open(canvas: HTMLCanvasElement, measure: () => Layout): Promise<Studio> {
    const options = (): StudioOptions => ({
      canvas,
      view: getState(),
      layout: measure(),
      onEvent(event) {
        if (event.type === 'live') {
          if (!event.on && getVersion() === '3d') void fall();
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
    /** The context is gone: the photos come up in the same place, and nothing is asked of the visitor. */
    async function fall() {
      const [lost, was] = [studio, last];
      becomeStill();
      document.body.classList.remove('is-dragging');
      const next = await engine(options);
      lost?.dispose();
      studio = next;
      // The lap goes on from the photo it was on, and an open planet stays as it was turned.
      if (was) {
        next.turnRings(was.stop);
        next.turnPlanet(was.spin.turn, was.spin.tilt);
      }
      // By now the line that says so may have taken its room at the foot of the page.
      next.update(getState(), measure());
      await next.load();
    }
    studio = await engine(options);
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

/** True where the 3D studio draws, false where its photos do. */
export const useLive = () => useVersion() === '3d';
