import { racingArena } from '../data/archive';
import { xToAlong, uncurveY } from './band';
import type { Core, Hand } from './core';
import { AUTHORS, GAMES, PHOTO_STEP, WEDGE } from './geometry';
import { clamp, mix, mod, type Spring } from './math';
import type { Pointer } from './placement';
import { authorInFront } from './rig';
import type { Stage } from './stage';
import type { DomeEvent, Target } from './types';

interface InputOptions {
  canvas: HTMLCanvasElement;
  core: Core;
  /** Null while the 3D room is not drawing, or the entry still owns the camera. */
  stage: () => Stage | null;
  emit: (event: DomeEvent) => void;
  /** Any touch: stops the idle drift and asks for a frame. */
  touch: () => void;
  /** Asks for a frame and keeps the water moving for a while. */
  wake: () => void;
  /** The hand let go of an axis: the camera, which waited for it, may travel. */
  released: (axis: Spring | null) => void;
}

type Hit = Pick<Hand, 'target' | 'unitsAt' | 'along' | 'side'>;

const DRAG_START = 6;
/** Half of the smallest finger target. */
const FINGER = 22;

/** Everything a pointer does on the canvas: take, turn 1:1, throw, click and point. */
export function createInput({ canvas, core, stage, emit, touch, wake, released }: InputOptions) {
  const { rig, spin } = core;
  let electing = 0;
  const pointer: Pointer = { x: 0, y: 0, touch: false, over: false };

  /* ---------- what is under the pointer ---------- */
  function rowAt(x: number, y: number, finger: boolean): Hit | null {
    const { shot, layout, rows } = core;
    const flat = uncurveY(y, x, layout.width, shot);
    // Thin rows reach further than they are drawn, until a finger can hit them.
    let index = -1;
    let closest = 1;
    for (let i = 0; i < GAMES; i++) {
      const row = rows[i];
      if (row.h <= 5) continue;
      const half = Math.max(row.h / 2 + 2, finger ? FINGER : 0);
      const away = Math.abs(flat - row.y - row.h / 2) / half;
      if (away <= closest) {
        closest = away;
        index = i;
      }
    }
    if (index < 0) return null;
    const along = (xToAlong(x, layout.width, shot) - xToAlong(shot.frontX, layout.width, shot)) / rows[index].w;
    // Read again on every step: the row changes size when the place changes under the hand.
    const photosAt = (at: number) => (xToAlong(at, layout.width, shot) - xToAlong(shot.frontX, layout.width, shot)) / Math.max(20, rows[index].w);
    const target: Target = { kind: 'row', index, photo: Math.floor(rig.trail[index] + 0.5 - along) };
    const way = onScenes(target) ? -1 : 1;
    return { target, unitsAt: at => photosAt(at) * way, along: Math.floor(along + 0.5), side: 0 };
  }

  function hitAt(room: Stage, x: number, y: number, finger: boolean): Hit | null {
    const { shot, view } = core;
    const grip = room.pick(x, y, finger ? 1 : 0);
    if (grip) {
      const { target, angleAt, side } = grip;
      const unit = target.kind === 'wedge' ? -WEDGE : PHOTO_STEP;
      return { target, unitsAt: at => angleAt(at) / unit, along: 0, side };
    }
    if (shot.planetAlpha > 0.5 && Math.hypot(x - shot.planetX, y - shot.planetY) < shot.planetSize / 2) {
      return { target: { kind: 'planet' }, unitsAt: at => -at / (shot.planetSize * 0.45), along: 0, side: 0 };
    }
    return view.place === 'archive' ? null : rowAt(x, y, finger);
  }

  /** Around the open planet the empty dome turns it too. */
  const around = (): Hit | null => (core.view.place === 'author' ? { target: { kind: 'dome' }, unitsAt: () => 0, along: 0, side: 0 } : null);

  /** The water comes after everything that stands in front of it. */
  function circuitAt(room: Stage, x: number, y: number, click: boolean) {
    const near = room.touchWater(x, y, click);
    return near && { target: { kind: 'circuit', index: near.circuit } satisfies Target, lit: near.lit };
  }

  const onScenes = (target: Target) => core.view.scene !== null && target.kind === 'row' && (target.index === core.view.game || target.index === core.view.other);
  function axisOf(target: Target): Spring | null {
    if (target.kind === 'dome' || (target.kind === 'planet' && core.view.place === 'author')) return null;
    if (target.kind === 'wedge' || target.kind === 'planet') return rig.globe;
    return onScenes(target) ? rig.scene : rig.lap;
  }

  /* ---------- hand ---------- */
  /** A lit circuit that was pressed: it opens its game if the pointer goes up on the same spot. */
  let press: { pointer: number; game: number; x: number; y: number } | null = null;

  function take(event: PointerEvent) {
    const room = stage();
    if (event.button || !room || core.hand) return;
    touch();
    press = null;
    const { offsetX: x, offsetY: y } = event;
    const finger = event.pointerType !== 'mouse';
    Object.assign(pointer, { x, y, touch: finger, over: true });
    let hit = hitAt(room, x, y, finger);
    if (!hit) {
      const near = circuitAt(room, x, y, true);
      core.hover = near?.target ?? null;
      if (near?.lit) press = { pointer: event.pointerId, game: near.target.index, x, y };
      if (!near) hit = around();
      if (!hit) return;
    }
    const axis = axisOf(hit.target);
    core.hand = { ...hit, pointer: event.pointerId, touch: finger, axis, held: 0, startX: x, startY: y, x, y, time: event.timeStamp, speed: 0, moved: false };
    if (axis === rig.lap && 'index' in hit.target) rig.lead = hit.target.index;
    if (axis) {
      axis.v = 0;
      axis.target = axis.x;
    } else spin.hold();
    core.hover = hit.target;
    canvas.setPointerCapture(event.pointerId);
    wake();
  }

  /** Turns the axis so the point that was taken stays under the hand, also while the room changes around it. */
  function hold() {
    const { hand } = core;
    if (hand?.moved && hand.axis) hand.axis.x = hand.axis.target = hand.held + hand.unitsAt(hand.x);
  }

  // Turning the rings makes the room a race, turning the globe makes it space.
  function startDrag(hand: Hand) {
    hand.moved = true;
    emit({ type: 'drag', on: true });
    const { place } = core.view;
    if (hand.axis === rig.lap) {
      if (place === 'race') return;
      if (place !== 'racing') emit({ type: 'go', place: 'racing' });
      if ('index' in hand.target) emit({ type: 'elect', game: hand.target.index });
    } else if (hand.axis === rig.globe && place !== 'home' && place !== 'orbitarium' && place !== 'author') emit({ type: 'go', place: 'orbitarium' });
  }

  function move(event: PointerEvent) {
    const { offsetX: x, offsetY: y } = event;
    const { hand, layout } = core;
    if (hand && event.pointerId === hand.pointer) {
      const { axis } = hand;
      if (!hand.moved) {
        const [dx, dy] = [x - hand.startX, axis ? 0 : y - hand.startY];
        const start = DRAG_START / Math.hypot(dx, dy);
        if (start > 1) return;
        if (axis) {
          hand.x = x;
          hand.held = axis.x - hand.unitsAt(x);
        } else {
          hand.x += dx * start;
          hand.y += dy * start;
        }
        startDrag(hand);
      }
      const seconds = Math.max(1, event.timeStamp - hand.time) / 1000;
      if (axis) hand.speed = mix(hand.speed, (hand.unitsAt(x) - hand.unitsAt(hand.x)) / seconds, 0.35);
      else if (core.view.place === 'author') spin.drag(x - hand.x, y - hand.y, seconds);
      hand.x = pointer.x = x;
      hand.y = pointer.y = y;
      hold();
      hand.time = event.timeStamp;
      touch();
      return;
    }
    const room = stage();
    if (event.pointerType !== 'mouse' || !room) return;
    if (!core.calm) {
      rig.peekX.target = (x / layout.width - 0.5) * 0.2;
      rig.peekY.target = (0.5 - y / layout.height) * 0.08;
    }
    Object.assign(pointer, { x, y, touch: false, over: true });
    const target = (core.hover = hitAt(room, x, y, false)?.target ?? circuitAt(room, x, y, false)?.target ?? around()?.target ?? null);
    // Pointing at a row or a ring already changes the circuit; the short pause avoids flicker on the way.
    window.clearTimeout(electing);
    if (core.view.place === 'racing' && (target?.kind === 'row' || target?.kind === 'ring') && target.index !== core.view.game) {
      electing = window.setTimeout(() => core.view.place === 'racing' && emit({ type: 'elect', game: target.index }), 90);
    }
    showCursor();
    wake();
  }

  function showCursor() {
    const { hover } = core;
    const pressed = hover?.kind === 'row' || hover?.kind === 'circuit' || (hover?.kind === 'planet' && axisOf(hover));
    canvas.style.cursor = !hover ? '' : pressed ? 'pointer' : 'grab';
  }

  /** The room moved under a mouse that did not: its label names what is there now. */
  function pointAgain() {
    const room = stage();
    if (!room || core.hand || !pointer.over || pointer.touch || core.hover?.kind === 'circuit') return;
    core.hover = (hitAt(room, pointer.x, pointer.y, false) ?? around())?.target ?? null;
    showCursor();
  }

  function release(event: PointerEvent, valid: boolean) {
    const { hand } = core;
    if (!hand || event.pointerId !== hand.pointer) return;
    core.hand = null;
    const { axis } = hand;
    if (hand.moved) emit({ type: 'drag', on: false });
    // The hand stopped before letting go: no throw.
    const thrown = !core.calm && event.timeStamp - hand.time <= 80;
    if (!axis) spin.release(thrown && valid); // A tap does nothing: a hand that turns the planet would close it by accident.
    else if (hand.moved) {
      // The spring lands on the piece the throw would reach.
      const top = axis === rig.lap ? 60 : 9;
      const speed = thrown ? clamp(hand.speed, -top, top) : 0;
      axis.target = Math.round(axis.x + speed / axis.speed);
      axis.v = speed;
      if (axis === rig.scene && core.view.scene !== null) showScene(axis.target);
    } else {
      axis.target = Math.round(axis.x);
      if (valid) click(hand);
    }
    if (hand.touch) pointer.over = false;
    if (hand.touch || hand.moved) core.hover = null;
    touch();
    released(axis);
  }

  function showScene(position: number) {
    const scenes = racingArena[core.view.game].scenes ?? [];
    rig.scene.target = clamp(position, 0, scenes.length - 1);
    emit({ type: 'scene', scene: scenes[rig.scene.target].n });
  }

  function click({ target, along }: Hand) {
    const { place, game } = core.view;
    if (target.kind === 'planet') emit({ type: 'open-author', author: authorInFront(rig) });
    else if (target.kind === 'wedge') {
      if (target.index === authorInFront(rig)) {
        if (place !== 'author') emit({ type: 'open-author', author: target.index });
      } else {
        turnGlobeTo(target.index);
        if (place !== 'home' && place !== 'orbitarium' && place !== 'author') emit({ type: 'go', place: 'orbitarium' });
      }
    } else if (target.kind === 'ring') emit({ type: 'open-game', game: target.index });
    else if (target.kind === 'row') {
      if (onScenes(target)) return showScene(Math.round(rig.scene.x) + along);
      if (target.photo !== undefined) rig.lap.target = target.photo; // the clicked photo comes to the middle
      if (place !== 'race' || target.index !== game) emit({ type: 'open-game', game: target.index });
    }
  }

  /** Shortest way round to an author. */
  function turnGlobeTo(author: number) {
    const now = Math.round(rig.globe.target);
    const half = Math.floor(AUTHORS / 2);
    rig.globe.target = now + mod(author - now + half, AUTHORS) - half;
  }

  function up(event: PointerEvent) {
    release(event, true);
    if (press?.pointer !== event.pointerId) return;
    const { game, x, y } = press;
    press = null;
    if (Math.hypot(event.offsetX - x, event.offsetY - y) >= DRAG_START) return;
    if (core.view.place !== 'race' || game !== core.view.game) emit({ type: 'open-game', game });
  }
  const cancel = (event: PointerEvent) => release(event, false);
  function leave() {
    window.clearTimeout(electing);
    if (core.hand) return;
    core.hover = null;
    pointer.over = false;
    rig.peekX.target = rig.peekY.target = 0;
    wake();
  }
  /** A tap already did its work on `pointerup`. The click the browser sends after it would press the button that
   *  the new place just put under the finger. */
  const noGhost = (event: TouchEvent) => event.cancelable && event.preventDefault();
  const listeners = { pointerdown: take, pointermove: move, pointerup: up, pointercancel: cancel, pointerleave: leave, touchend: noGhost };
  for (const [name, listener] of Object.entries(listeners)) canvas.addEventListener(name, listener as EventListener);

  return {
    pointer,
    turnGlobeTo,
    hold,
    pointAgain,
    dispose() {
      window.clearTimeout(electing);
      for (const [name, listener] of Object.entries(listeners)) canvas.removeEventListener(name, listener as EventListener);
    }
  };
}
