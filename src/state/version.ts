import { useSyncExternalStore } from 'react';
import { hasGpu } from '../lib/gpu';

/** The two versions of the studio: drawn by three.js on the GPU, or photos of it (src/ui/still) under the same page. */
type Version = '3d' | 'still';

// Decided once, before the code or any picture of either is asked for. Only a lost context changes it, to `still`.
let version: Version = hasGpu() ? '3d' : 'still';
let stopped = false;
const listeners = new Set<() => void>();

export const getVersion = () => version;
/** There is a GPU, but the 3D did not come or did not stay: loading the page again may bring it back. */
export const hasStopped = () => stopped;

/** The GPU went away in the middle of the visit: the photos take over, in the same place. */
export function becomeStill() {
  if (version === 'still') return;
  version = 'still';
  stopped = true;
  listeners.forEach(listener => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
/** The version that is on: for whatever the page says or shows only in one of them. */
export const useVersion = () => useSyncExternalStore(subscribe, getVersion);
