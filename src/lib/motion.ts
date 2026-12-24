import { useSyncExternalStore } from 'react';

const reducedMotion = '(prefers-reduced-motion: reduce)';
/** A phone on its side: too low for a line at the foot of the page. The style sheets ask the same question. */
const lowWindow = '(max-height: 479.98px) and (min-aspect-ratio: 1/1)';

const matches = (query: string) => window.matchMedia(query).matches;

export const prefersReducedMotion = () => matches(reducedMotion);

const following = (query: string) => (onChange: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
};
const [followReduced, followLow] = [following(reducedMotion), following(lowWindow)];
/** Live `prefers-reduced-motion: reduce`. */
export const useReducedMotion = () => useSyncExternalStore(followReduced, prefersReducedMotion);
export const useLowWindow = () => useSyncExternalStore(followLow, () => matches(lowWindow));

/** Model on top, text under it. The style sheets ask the same question. */
export const prefersPortrait = () => matches('(max-aspect-ratio: 1/1)');

/** Runs a callback when the browser is idle. Safari has no requestIdleCallback. */
export function whenIdle(callback: () => void) {
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(callback, { timeout: 1500 });
  else window.setTimeout(callback, 300);
}
