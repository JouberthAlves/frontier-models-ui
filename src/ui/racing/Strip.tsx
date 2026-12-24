import { useLayoutEffect, useRef, type FocusEvent, type PointerEvent, type ReactNode, type RefObject, type WheelEvent } from 'react';
import { prefersReducedMotion } from '../../lib/motion';
import { Icon } from '../controls/Icon';

/** px a mouse has to go for a press to be a drag. */
const DRAG = 5;
/** For a finger: px that the names may be apart from each other, more than they are, and which part of a name the edge may
 *  cut. With a whole word at the edge the line looks as if it ended there. A mouse has the arrow. */
const LOOSE = 12;
const CUT = [0.3, 0.72];

const itemsOf = (room: HTMLElement) => [...room.querySelectorAll<HTMLElement>('[data-item]')];
const slides = (room: HTMLElement) => getComputedStyle(room).overflowX === 'auto' && room.scrollWidth > room.clientWidth;
const behavior = () => (prefersReducedMotion() ? 'auto' : 'smooth');
/** Brings an item to the middle of the line that it slides in, if it does. */
export function centre(item: HTMLElement) {
  for (let room = item.closest<HTMLElement>('.strip__room'); room; room = room.parentElement?.closest<HTMLElement>('.strip__room') ?? null) {
    if (!slides(room)) continue;
    const [box, own] = [item.getBoundingClientRect(), room.getBoundingClientRect()];
    room.scrollTo({ left: room.scrollLeft + box.x + box.width / 2 - own.x - own.width / 2, behavior: behavior() });
  }
}

function loosen(room: HTMLElement) {
  room.style.setProperty('--loose', '0px');
  // The names may be in a line that slides as a part of a longer one: that one says it.
  if (!slides(room)) return void room.style.removeProperty('--loose');
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const { x } = room.getBoundingClientRect();
  const names = itemsOf(room).map((item, i) => {
    const { paddingLeft, paddingRight } = getComputedStyle(item);
    const box = item.getBoundingClientRect();
    return { i, left: box.x - x + room.scrollLeft + parseFloat(paddingLeft), width: box.width - parseFloat(paddingLeft) - parseFloat(paddingRight) };
  });
  const cut = (by: number) => names.some(({ i, left, width }) => {
    const share = (room.clientWidth - left - by * (2 * i + 1)) / width;
    return share > CUT[0] && share < CUT[1];
  });
  const by = Array.from({ length: LOOSE + 1 }, (_, i) => i).find(cut) ?? 0;
  room.style.setProperty('--loose', `${by}px`);
}

interface StripProps {
  className: string;
  /** The element that slides, for whoever puts something behind a word of it. */
  room?: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}

/** A line of words that may be longer than its room: it slides under a finger, a mouse, the wheel and the focus, an arrow
 *  says for a mouse where it goes on, and for a finger a name is always cut by the edge. The style sheet says in which
 *  windows it is one: with all its words in sight it does nothing. */
export function Strip({ className, room: given, children }: StripProps) {
  const mine = useRef<HTMLDivElement>(null);
  const room = given ?? mine;
  const press = useRef<{ x: number; from: number; dragged: boolean } | null>(null);

  const say = () => {
    const { current } = room;
    if (!current?.parentElement) return;
    // By the last name, and not by what the room holds: the tag of the chosen one may not be in its new place yet.
    const last = itemsOf(current).pop()?.getBoundingClientRect().right ?? 0;
    const { right } = current.getBoundingClientRect();
    current.parentElement.dataset.more = `${current.scrollLeft > 2 ? 'before' : ''} ${last > right + 2 ? 'after' : ''}`.trim();
  };
  useLayoutEffect(() => {
    const { current } = room;
    if (!current) return;
    const measure = () => {
      loosen(current);
      say();
    };
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(current);
    current.querySelectorAll('ul').forEach(list => sizes.observe(list));
    return () => sizes.disconnect();
    // It measures through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const down = ({ pointerType, button, clientX, currentTarget }: PointerEvent<HTMLElement>) => {
    press.current = slides(currentTarget) && pointerType === 'mouse' && button === 0 ? { x: clientX, from: currentTarget.scrollLeft, dragged: false } : null;
  };
  const move = ({ buttons, clientX, currentTarget, pointerId }: PointerEvent<HTMLElement>) => {
    const { current } = press;
    if (!current || !buttons) return;
    if (!current.dragged && Math.abs(clientX - current.x) < DRAG) return;
    if (!current.dragged) currentTarget.setPointerCapture(pointerId);
    current.dragged = true;
    currentTarget.scrollLeft = current.from + current.x - clientX;
  };
  const go = (way: number) => room.current?.scrollBy({ left: way * room.current.clientWidth * 0.7, behavior: behavior() });
  return (
    <div className={`strip ${className}`}>
      <div
        ref={room}
        className="strip__room"
        onScroll={say}
        // A wheel that only goes up and down still gets to the end of the line.
        onWheel={(event: WheelEvent<HTMLElement>) => {
          event.currentTarget.scrollLeft += event.deltaY;
        }}
        onPointerDown={down}
        onPointerMove={move}
        onClickCapture={event => {
          if (press.current?.dragged && event.detail) event.stopPropagation();
        }}
        onFocus={(event: FocusEvent<HTMLElement>) => event.target.matches(':focus-visible') && centre(event.target)}
      >
        {children}
      </div>
      {/* Only for a mouse: the keyboard gets to every word by itself. */}
      {([['before', 'back', -1], ['after', 'forward', 1]] as const).map(([side, icon, way]) => (
        <button key={side} type="button" className={`strip__more is-${side}`} tabIndex={-1} aria-hidden="true" onClick={() => go(way)}>
          <Icon name={icon} />
        </button>
      ))}
    </div>
  );
}
