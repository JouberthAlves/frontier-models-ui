import { useLayoutEffect, type ReactNode, type RefObject } from 'react';
import { prefersReducedMotion } from '../lib/motion';

/** ms that the words of a place take to go. */
const GOES = 150;

/** The text of a place does not go in one blow: a copy of it, that nothing can touch, stays for a moment and fades. The
 *  page is already the next one by then. `text`: the element that `useStage` measures. */
export function Leaving({ text, children }: { text: RefObject<HTMLElement | null>; children: ReactNode }) {
  useLayoutEffect(() => {
    const section = text.current?.closest<HTMLElement>('section');
    return () => {
      if (!section?.parentElement || prefersReducedMotion()) return;
      const copy = section.cloneNode(true) as HTMLElement;
      copy.classList.add('is-leaving');
      copy.inert = true;
      copy.ariaHidden = 'true';
      // The page is measured by these.
      for (const one of [copy, ...copy.querySelectorAll('[data-covers]')]) one.removeAttribute('data-covers');
      section.parentElement.append(copy);
      void copy.animate({ opacity: [1, 0] }, { duration: GOES, fill: 'forwards' }).finished.finally(() => copy.remove());
    };
  }, [text]);
  return children;
}
