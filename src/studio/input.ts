import type { Vector3 } from 'three';
import { TAU } from '../lib/math';
import type { Camera } from './camera';
import type { Lamp } from './lamp';
import { PHOTO } from './measures';
import type { Pick } from './pick';
import type { Rig } from './rig';
import type { StudioEvent, Target } from './types';

type Piece = Extract<StudioEvent, { type: 'drag' }>['piece'];

interface Drag {
  id: number;
  target: Target;
  piece: Exclude<Piece, null>;
  x: number;
  y: number;
  /** The pointer went far enough: it is a drag, not a click. */
  moved: boolean;
  slack: number;
  /** What the piece had when the hand took it. */
  start: { globe: number; lap: number; around: number; height: number };
  /** Last angle of the pointer around the piece, and how much it turned since the start. */
  angle: number;
  turned: number;
}

const PIECES: Record<Target['kind'], Exclude<Piece, null>> = {
  wedge: 'globe',
  planet: 'planet',
  ring: 'rings',
  crank: 'crank',
  drawer: 'light',
  table: 'light'
};
/** px a click may slip. */
const SLACK = { mouse: 4, touch: 9 };

const sameTarget = (a: Target | null, b: Target | null) =>
  a?.kind === b?.kind && (!a || !b || JSON.stringify(a) === JSON.stringify(b));

interface InputOptions {
  canvas: HTMLCanvasElement;
  camera: Camera;
  lamp: Lamp;
  rig: Rig;
  pick: Pick;
  /** Axis of the model. */
  axis: Vector3;
  /** The hand may touch the model: not during the entry. */
  open(): boolean;
  wake(): void;
  click(target: Target): void;
  /** A dragged piece was let go and is running on. */
  released(piece: Exclude<Piece, null>): void;
  emit(event: StudioEvent): void;
}

/** The hand on the model, the same with a mouse, a pen or a finger. The page never scrolls, so a finger that slides in
 *  any direction belongs to the piece under it; two fingers still zoom the page. */
export function createInput({ canvas, camera, lamp, rig, pick, axis, open, wake, click, released, emit }: InputOptions) {
  let drag: Drag | null = null;
  let hovered: Target | null = null;
  const events = new AbortController();
  const { signal } = events;
  canvas.style.touchAction = 'pinch-zoom';

  const at = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const angleOn = (piece: Piece, x: number, y: number) => (piece === 'rings' ? pick.onRings(x, y).angle : piece === 'crank' ? pick.onCrank(x, y) : 0);

  function hover(target: Target | null, x = 0, y = 0) {
    if (sameTarget(target, hovered)) return;
    hovered = target;
    rig.point(target);
    emit({ type: 'hover', target: target?.kind === 'table' ? null : target, x, y });
    wake();
  }

  function move(d: Drag, x: number, y: number) {
    if (d.piece === 'globe') {
      // Only what goes across the axis, as it stands on the screen, turns the globe.
      const [sideways, upright] = [axis.dot(camera.right), axis.dot(camera.up)];
      const across = ((x - d.x) * upright + (y - d.y) * sideways) / (Math.hypot(sideways, upright) || 1);
      rig.globe.target = d.start.globe + (across * camera.distance) / camera.focal;
    } else if (d.piece === 'rings' || d.piece === 'crank') {
      if (d.piece === 'rings' && pick.onRings(x, y).t <= 0) return;
      const angle = angleOn(d.piece, x, y);
      const by = angle - d.angle - TAU * Math.round((angle - d.angle) / TAU);
      d.angle = angle;
      d.turned += by;
      if (d.piece === 'rings') rig.lap.target = d.start.lap - d.turned / PHOTO;
      else rig.turnCrank(by);
    } else if (d.piece === 'light') {
      const unit = camera.distance / camera.focal;
      const { back, right } = camera;
      const flat = Math.hypot(back.x, back.z) || 1;
      const [across, near] = [(x - d.x) * unit, ((y - d.y) * unit) / Math.max(0.35, back.y)];
      lamp.carry(d.start, right.x * across + (back.x / flat) * near, right.z * across + (back.z / flat) * near);
    }
  }

  canvas.addEventListener(
    'pointerdown',
    event => {
      if (drag || !open() || (event.pointerType === 'mouse' && event.button !== 0)) return;
      const { x, y } = at(event);
      const target = pick.at(x, y);
      const piece = PIECES[target.kind];
      drag = {
        id: event.pointerId,
        target,
        piece,
        x,
        y,
        moved: false,
        slack: event.pointerType === 'mouse' ? SLACK.mouse : SLACK.touch,
        start: { globe: rig.globe.x, lap: rig.lap.x, around: lamp.around.x, height: lamp.height.x },
        angle: angleOn(piece, x, y),
        turned: 0
      };
      canvas.setPointerCapture(event.pointerId);
      rig.touch();
      wake();
    },
    { signal }
  );

  canvas.addEventListener(
    'pointermove',
    event => {
      const { x, y } = at(event);
      if (!drag) {
        if (event.pointerType === 'mouse' && open()) hover(pick.at(x, y), x, y);
        return;
      }
      if (event.pointerId !== drag.id) return;
      if (!drag.moved) {
        if (Math.hypot(x - drag.x, y - drag.y) < drag.slack) return;
        drag.moved = true;
        const { piece } = drag;
        if (piece === 'light') lamp.around.speed = lamp.height.speed = 11;
        if (piece === 'crank') rig.crankSpeed('held');
        rig.hold(piece === 'globe' ? rig.globe : piece === 'rings' ? rig.lap : piece === 'crank' ? rig.crank : null);
        hover(null);
        emit({ type: 'drag', piece });
      }
      rig.touch();
      move(drag, x, y);
      wake();
    },
    { signal }
  );

  function drop(event: PointerEvent, cancelled: boolean) {
    if (!drag || event.pointerId !== drag.id) return;
    const { piece, target, moved } = drag;
    drag = null;
    rig.touch();
    if (moved) {
      if (piece === 'crank') {
        rig.crankSpeed('loose');
        for (const spring of [rig.crank, rig.lap, rig.globe]) rig.release(spring);
      } else if (piece === 'globe') rig.release(rig.globe);
      else if (piece === 'rings') rig.release(rig.lap);
      released(piece);
      emit({ type: 'drag', piece: null });
    } else if (!cancelled) click(target);
    wake();
  }
  canvas.addEventListener('pointerup', event => drop(event, false), { signal });
  canvas.addEventListener('pointercancel', event => drop(event, true), { signal });
  canvas.addEventListener('pointerleave', () => !drag && hover(null), { signal });

  return {
    get dragging() {
      return drag?.moved ? drag.piece : null;
    },
    dispose: () => events.abort()
  };
}
