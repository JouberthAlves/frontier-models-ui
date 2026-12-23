import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { runEntry } from '../entry/entry';
import { prefersPortrait } from '../lib/motion';
import { getState } from '../state/store';
import type { Layout } from '../studio/types';
import { stage } from './stage';

/** Width over height of the free window from which the engine frames the model as in the mockup. */
const LYING = 1.2;

/** Opens the studio and keeps it and the page in step: the page says what its text leaves free. */
export function useStage(count: (arrived: number, total: number) => string) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  /** The text of the current place: beside the model, or under it in an upright window. */
  const column = useRef<HTMLElement>(null);
  const [arrived, setArrived] = useState(false);

  const measure = (): Layout => {
    const { innerWidth: width, innerHeight: height } = window;
    const box = column.current?.getBoundingClientRect();
    const free = { x: 0, y: 0, w: width, h: height };
    if (box && prefersPortrait()) free.h = Math.max(0, box.top);
    else if (box) {
      free.x = Math.min(width, box.right);
      free.w = width - free.x;
      // Beside the text the model keeps the shape of the lying window: in a squarish one the engine would take the
      // upright shot, with the rings going under the letters. The rest goes above and below.
      free.h = Math.min(height, free.w / LYING);
      free.y = (height - free.h) / 2;
    }
    return { width, height, free };
  };
  const settle = () => stage.studio?.update(getState(), measure());

  useLayoutEffect(() => {
    if (!canvas.current) return;
    const studio = stage.open(canvas.current, measure());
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
      studio.dispose();
    };
    // The studio lives as long as the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Every render may have changed a text or the place.
  useLayoutEffect(settle);

  // The control that was clicked is gone: the focus goes to the title, not to nowhere.
  const { place } = getState();
  const before = useRef(place);
  useEffect(() => {
    if (before.current === place) return;
    before.current = place;
    if (document.activeElement === document.body) title.current?.focus({ preventScroll: true });
  }, [place]);

  return { canvas, title, column, arrived };
}
