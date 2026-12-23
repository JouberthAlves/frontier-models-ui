import { useLayoutEffect, useRef, type RefObject } from 'react';

/** The cream tag that stands behind one item of a list of words, and slides when another is chosen. `list` is a
 *  positioned element with the tag and the items in it, `data-item` on each one. */
export function useTag<T extends HTMLElement>(chosen: string | number | null): { list: RefObject<T | null>; tag: RefObject<HTMLSpanElement | null> } {
  const list = useRef<T>(null);
  const tag = useRef<HTMLSpanElement>(null);
  const before = useRef<typeof chosen>(null);
  useLayoutEffect(() => {
    const place = () => {
      const item = list.current?.querySelector<HTMLElement>(`[data-item="${chosen}"]`);
      if (!item || !tag.current) return;
      tag.current.style.width = `${item.offsetWidth}px`;
      tag.current.style.transform = `translate(${item.offsetLeft}px, ${item.offsetTop}px)`;
    };
    if (before.current === null && tag.current) {
      // Nothing was chosen: it is there at once, it does not come from the corner.
      tag.current.style.transition = 'none';
      place();
      void tag.current.offsetWidth;
      tag.current.style.transition = '';
    } else place();
    before.current = chosen;
    // The letters may still be on their way, and another language or window makes other widths.
    const sizes = new ResizeObserver(place);
    if (list.current) sizes.observe(list.current);
    list.current?.querySelectorAll('[data-item]').forEach(item => sizes.observe(item));
    return () => sizes.disconnect();
  }, [chosen]);
  return { list, tag };
}
