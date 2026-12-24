import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { runEntry } from '../entry/entry';
import { prefersPortrait } from '../lib/motion';
import { getState } from '../state/store';
import type { Layout, Rect } from '../studio/types';
import { stage } from './stage';

/** Something to press that has paper of its own, or gets it when it is chosen: a corner of it over the model would look as
 *  bad as a word there. */
const PAPER = '.button, .names [data-item]';
/** px of that paper that need no air around them: there is some between its edge and its letters. */
const INSET = 8;
/** Every line of ink inside some elements, by the box of its letters. `papers`: by the box of its paper, where it has one. */
export function wordsIn(roots: (Element | null | undefined)[], papers = false): Rect[] {
  const words: Rect[] = [];
  const line = document.createRange();
  for (const root of roots) {
    if (!root) continue;
    const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const { currentNode: text } = texts;
      const { parentElement: around } = text;
      // Some titles are only for the ear.
      if (!text.nodeValue?.trim() || !around || around.closest('.hidden') || getComputedStyle(around).clipPath === 'inset(50%)') continue;
      const paper = papers && around.closest(PAPER);
      line.selectNodeContents(text);
      const inset = paper ? INSET : 0;
      for (const box of paper ? [paper.getBoundingClientRect()] : line.getClientRects()) {
        const [x, y, w, h] = [box.x + inset, box.y + inset, box.width - 2 * inset, box.height - 2 * inset];
        if (w > 1 && h > 1 && x < window.innerWidth && x + w > 0) words.push({ x, y, w, h });
      }
    }
  }
  return words;
}

/** Opens the studio and keeps it and the page in step: the page says what its text leaves free. */
export function useStage(count: (arrived: number, total: number) => string) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  /** The text of the current place: beside the model, or under it in an upright window. */
  const column = useRef<HTMLElement>(null);
  const [arrived, setArrived] = useState(false);

  const measure = (): Layout => {
    const { innerWidth: width, innerHeight: height } = window;
    let [left, top, right, bottom] = [0, 0, width, height];
    const box = column.current?.getBoundingClientRect();
    if (box && prefersPortrait()) bottom = Math.max(0, box.top);
    else if (box) left = Math.min(width, box.right);
    document.querySelectorAll<HTMLElement>('[data-covers]').forEach(element => {
      const covers = element.getBoundingClientRect();
      if (!covers.width || !covers.height) return;
      // The menu is a line at the top or, in an upright window, at the foot.
      const side = element.dataset.covers === 'line' ? (prefersPortrait() ? 'bottom' : 'top') : element.dataset.covers;
      if (side === 'top') top = Math.max(top, covers.bottom);
      if (side === 'bottom') bottom = Math.min(bottom, covers.top);
      if (side === 'left') left = Math.max(left, covers.right);
      if (side === 'right') right = Math.min(right, covers.left);
    });
    return {
      width,
      height,
      free: { x: left, y: top, w: Math.max(0, right - left), h: Math.max(0, bottom - top) },
      column: { x: box?.x ?? 0, y: box?.y ?? 0, w: box?.width ?? 0, h: box?.height ?? 0 },
      words: wordsIn([column.current?.closest('section'), document.querySelector('.rows:not(.is-home)'), document.querySelector('.language')], true)
    };
  };
  const settle = () => stage.studio?.update(getState(), measure());

  useLayoutEffect(() => {
    if (!canvas.current) return;
    const studio = stage.open(canvas.current, measure);
    window.addEventListener('resize', settle);
    void document.fonts.ready.then(settle);
    void runEntry({
      studio,
      count,
      title: () => [...(title.current?.children ?? [])] as HTMLElement[],
      onArrive: () => setArrived(true)
    });
    return () => {
      window.removeEventListener('resize', settle);
      void studio.then(() => stage.studio?.dispose());
    };
    // The studio lives as long as the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Every render may have changed a text or the place.
  useLayoutEffect(settle);
  const { place } = getState();
  // A part of the text may also change by itself: a list that opens, a button that comes.
  useLayoutEffect(() => {
    const { current } = column;
    if (!current) return;
    const [sizes, texts] = [new ResizeObserver(settle), new MutationObserver(settle)];
    sizes.observe(current);
    texts.observe(current, { childList: true, characterData: true, subtree: true });
    return () => {
      sizes.disconnect();
      texts.disconnect();
    };
    // It measures through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place]);

  // The control that was clicked is gone, or is on its way out: the focus goes to the title, not to nowhere.
  const before = useRef(place);
  useEffect(() => {
    if (before.current === place) return;
    before.current = place;
    const { activeElement } = document;
    if (activeElement === document.body || activeElement?.closest('[inert]')) title.current?.focus({ preventScroll: true });
  }, [place]);

  return { canvas, title, column, arrived };
}
