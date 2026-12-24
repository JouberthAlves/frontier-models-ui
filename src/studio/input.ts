import type { Grip } from './hand';
import type { StudioEvent, Target } from './types';

interface Press {
  id: number;
  target: Target;
  x: number;
  y: number;
  slack: number;
  /** The pointer went far enough: it is a drag, not a click. */
  grip: Grip | null;
}

/** px a click may slip. */
const SLACK = { mouse: 4, touch: 9 };

const sameTarget = (a: Target | null, b: Target | null) =>
  a?.kind === b?.kind && (!a || !b || JSON.stringify(a) === JSON.stringify(b));

interface InputOptions {
  /** What the pointer moves over: the canvas or, in the still version, its photos. */
  canvas: HTMLElement;
  /** What is under a px of the page. */
  at(x: number, y: number): Target;
  /** Takes a piece in the hand, where the pointer went down. */
  grab(target: Target, x: number, y: number): Grip;
  point(target: Target | null): void;
  click(target: Target): void;
  /** A dragged piece was let go and is running on. */
  released(grip: Grip): void;
  /** The hand may touch the model: not during the entry. */
  open(): boolean;
  /** The pointer did something: the model does not turn by itself for a while, and the picture is drawn. */
  touch(): void;
  emit(event: StudioEvent): void;
}

/** The hand on the model, the same with a mouse, a pen or a finger. The page never scrolls, so a finger that slides in
 *  any direction belongs to the piece under it; two fingers still zoom the page. */
export function createInput({ canvas, at, grab, point, click, released, open, touch, emit }: InputOptions) {
  let press: Press | null = null;
  let hovered: Target | null = null;
  const events = new AbortController();
  const { signal } = events;
  canvas.style.touchAction = 'pinch-zoom';

  const place = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  function hover(target: Target | null, x = 0, y = 0) {
    if (sameTarget(target, hovered)) return;
    hovered = target;
    point(target);
    emit({ type: 'hover', target: target?.kind === 'table' ? null : target, x, y });
  }

  canvas.addEventListener(
    'pointerdown',
    event => {
      if (press || !open() || (event.pointerType === 'mouse' && event.button !== 0)) return;
      const { x, y } = place(event);
      press = { id: event.pointerId, target: at(x, y), x, y, slack: event.pointerType === 'mouse' ? SLACK.mouse : SLACK.touch, grip: null };
      canvas.setPointerCapture(event.pointerId);
      touch();
    },
    { signal }
  );

  canvas.addEventListener(
    'pointermove',
    event => {
      const { x, y } = place(event);
      if (!press) {
        if (event.pointerType === 'mouse' && open()) hover(at(x, y), x, y);
        return;
      }
      if (event.pointerId !== press.id) return;
      if (!press.grip) {
        if (Math.hypot(x - press.x, y - press.y) < press.slack) return;
        press.grip = grab(press.target, press.x, press.y);
        hover(null);
        emit({ type: 'drag', piece: press.grip.piece });
      }
      press.grip.move(x, y);
      touch();
    },
    { signal }
  );

  function drop(event: PointerEvent, cancelled: boolean) {
    if (!press || event.pointerId !== press.id) return;
    const { target, grip } = press;
    press = null;
    if (grip) {
      grip.drop();
      released(grip);
      emit({ type: 'drag', piece: null });
    } else if (!cancelled) click(target);
    touch();
  }
  canvas.addEventListener('pointerup', event => drop(event, false), { signal });
  canvas.addEventListener('pointercancel', event => drop(event, true), { signal });
  // After a tap the browser sends a click to whatever is under the finger by then: in another place, a control that just came.
  canvas.addEventListener('touchend', event => event.cancelable && event.preventDefault(), { signal, passive: false });
  canvas.addEventListener('pointerleave', () => !press && hover(null), { signal });

  return {
    /** The place changed under the pointer: what it is over has to answer anew. */
    forget() {
      hovered = null;
    },
    dispose: () => events.abort()
  };
}
