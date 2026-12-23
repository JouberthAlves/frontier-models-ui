import { useSyncExternalStore } from 'react';

export const reducedMotion = '(prefers-reduced-motion: reduce)';

const matches = (query: string) => window.matchMedia(query).matches;

export const prefersReducedMotion = () => matches(reducedMotion);

function subscribeReduced(onChange: () => void) {
  const media = window.matchMedia(reducedMotion);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}
/** Live `prefers-reduced-motion: reduce`. */
export const useReducedMotion = () => useSyncExternalStore(subscribeReduced, prefersReducedMotion);

/** Model on top, text under it. The style sheets ask the same question. */
export const prefersPortrait = () => matches('(max-aspect-ratio: 1/1)');
export const isTouchDevice = () => matches('(hover: none) and (pointer: coarse)');
export const isSmallScreen = () => matches('(max-width: 767px)');

/** Runs a callback when the browser is idle. Safari has no requestIdleCallback. */
export function whenIdle(callback: () => void) {
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(callback, { timeout: 1500 });
  else window.setTimeout(callback, 300);
}
