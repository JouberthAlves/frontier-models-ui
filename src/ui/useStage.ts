import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Anchor, Layout } from '../dome/types';
import { NARROW } from '../dome/geometry';
import { runEntry } from '../entry/entry';
import { getState } from '../state/store';
import { room } from './room';

const SIDES = ['left', 'right', 'top', 'bottom', 'maxWidth'] as const;

function place(block: HTMLElement | null, anchor: Anchor) {
  if (!block) return;
  for (const side of SIDES) block.style[side] = anchor[side] === undefined ? '' : `${anchor[side]}px`;
  block.style.setProperty('--top', `${anchor.top ?? 0}px`);
}

/** Opens the room and keeps it and the page in step: the page says how big its parts are, the room answers
 *  where the floating block of the current place goes. */
export function useStage(count: (arrived: number, total: number) => string) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const header = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  /** Controls over the console: they take height only on narrow screens. */
  const strip = useRef<HTMLElement>(null);
  /** Console and, over it, the notice. */
  const base = useRef<HTMLDivElement>(null);
  /** Floating block of the place, when it has one. */
  const block = useRef<HTMLElement>(null);
  const [arrived, setArrived] = useState(false);

  const measure = (): Layout => {
    const { place } = getState();
    const width = canvas.current?.offsetWidth ?? window.innerWidth;
    // A phone on its side has the console and the actions beside the stage, not over its lower edge.
    const beside = width < window.innerWidth;
    const { offsetLeft: x = 0, offsetWidth: w = 0, offsetHeight: h = 0 } = block.current ?? {};
    return {
      width,
      height: window.innerHeight,
      header: header.current?.getBoundingClientRect().bottom ?? 0,
      console: beside ? 0 : (base.current?.offsetHeight ?? 0),
      actions: width < NARROW && !beside ? (strip.current?.offsetHeight ?? 0) : 0,
      authors: place === 'orbitarium' ? h : 0,
      prompt: place === 'prompts' ? { x, w, h } : { x: 0, w: 0, h: 0 }
    };
  };
  const settle = () => {
    if (!room.dome) return;
    const layout = measure();
    document.documentElement.style.setProperty('--base', `${layout.console}px`);
    place(block.current, room.dome.update(getState(), layout));
  };

  useLayoutEffect(() => {
    if (!canvas.current || !header.current || !strip.current || !base.current) return;
    const dome = room.open(canvas.current, measure());
    const sizes = new ResizeObserver(settle);
    for (const part of [header.current, strip.current, base.current]) sizes.observe(part);
    window.addEventListener('resize', settle);
    void runEntry({
      dome,
      count,
      title: () => [...(title.current?.children ?? [])] as HTMLElement[],
      onArrive: () => setArrived(true)
    });
    return () => {
      sizes.disconnect();
      window.removeEventListener('resize', settle);
      dome.dispose();
    };
    // The room lives as long as the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Every render may have changed a text, a list or the place.
  useLayoutEffect(settle);

  // The control that was clicked may be gone: the focus goes to the title, not to nowhere.
  const at = getState().place;
  const before = useRef(at);
  useEffect(() => {
    if (before.current === at) return;
    before.current = at;
    if (document.activeElement === document.body) title.current?.focus({ preventScroll: true });
  }, [at]);

  return { canvas, header, title, strip, base, block, arrived };
}
