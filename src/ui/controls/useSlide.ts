import { useLayoutEffect, useRef, type RefObject } from 'react';
import { prefersReducedMotion } from '../../lib/motion';

/** ms and way of a line that goes to its new place. */
const SLIDE = { duration: 260, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)' };

/** A list that opens in the middle of a column moves all of its lines. They go there, and do not jump under the eye.
 *  `part`: an element of the column. `state`: what changes its height. Returns what has to be called right before that. */
export function useSlide(part: RefObject<HTMLElement | null>, state: unknown): () => void {
  const before = useRef<Map<Element, number> | null>(null);
  const linesOf = () => [...(part.current?.closest('.column')?.children ?? [])].filter(line => getComputedStyle(line).position !== 'fixed');

  useLayoutEffect(() => {
    const tops = before.current;
    before.current = null;
    if (!tops || prefersReducedMotion()) return;
    const moves = linesOf().flatMap(line => {
      const was = tops.get(line);
      const by = was === undefined ? 0 : was - line.getBoundingClientRect().top;
      return Math.abs(by) > 1 ? [line.animate({ translate: [`0 ${by}px`, '0 0'] }, SLIDE).finished] : [];
    });
    // The studio measured the page with its lines on their way.
    if (moves.length) void Promise.allSettled(moves).then(() => window.dispatchEvent(new Event('resize')));
    // Asked for by whoever is about to change it, and only then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return () => {
    before.current = new Map(linesOf().map(line => [line, line.getBoundingClientRect().top]));
  };
}
