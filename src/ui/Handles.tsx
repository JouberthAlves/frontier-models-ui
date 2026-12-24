import { useEffect, useEffectEvent, useRef, type KeyboardEvent, type RefObject } from 'react';
import { orbitArena } from '../data/archive';
import { useI18n } from '../i18n/i18n';
import { PHOTOS } from '../lib/lap';
import { clamp } from '../lib/math';
import { getState, go, openAuthor, useStore } from '../state/store';
import { LIMITS } from '../studio/places/spots';
import type { Frame, Target } from '../studio/types';
import { ellipseIn, LEAN } from './ellipse';
import { findOpen, measureRoom, type Point } from './guide/room';
import { useFrame } from './lay';
import { stage, useLive } from './stage';

// The pieces for the keyboard: invisible handles over them, which the mouse ignores. A place shows the ones it needs.

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 };
/** Two directions in one handle: the light goes around the table and up, the open planet turns and tilts. */
const PUSHES: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
const LIGHT_STEP = [10, 5];
const PLANET_STEP = 15;
/** Smallest side of a handle, in px. */
const TARGET = 44;

function fit({ style }: HTMLElement, x: number, y: number, w: number, h: number, turn = 0) {
  const [across, down] = [Math.max(w, TARGET), Math.max(h, TARGET)];
  style.transform = `translate(${x - (across - w) / 2}px, ${y - (down - h) / 2}px) rotate(${turn}rad)`;
  style.width = `${across}px`;
  style.height = `${down}px`;
}
function say(handle: HTMLElement, now: number, text: string) {
  if (handle.getAttribute('aria-valuetext') === text) return;
  handle.setAttribute('aria-valuenow', String(now));
  handle.setAttribute('aria-valuetext', text);
}

const pointsAt = (target: Target) => ({
  onFocus: () => stage.studio?.point(target),
  onBlur: () => stage.studio?.point(null)
});
const onKey = (turn: (step: number) => void, toEnd: (last: boolean, now: number) => void, enter?: () => void) => (event: KeyboardEvent) => {
  const step = STEPS[event.key];
  if (step) turn(step);
  else if (event.key === 'Home' || event.key === 'End') toEnd(event.key === 'End', Number(event.currentTarget.getAttribute('aria-valuenow')));
  else if (enter && (event.key === 'Enter' || event.key === ' ')) enter();
  else return;
  event.preventDefault();
};
const onPush = (push: (across: number, up: number) => void, reset: () => void) => (event: KeyboardEvent) => {
  const move = PUSHES[event.key];
  if (move) push(...move);
  else if (event.key === 'Home') reset();
  else return;
  event.preventDefault();
};

/** An element that follows the frames of the studio. */
function useHandle(follow: (handle: HTMLElement, frame: Frame) => void): RefObject<HTMLDivElement | null> {
  const handle = useRef<HTMLDivElement>(null);
  useFrame(frame => handle.current && follow(handle.current, frame));
  return handle;
}

/** Turns the globe from author to author. Enter opens the one in front, or goes to the Orbitarium from the start. */
export function GlobeHandle() {
  const { t } = useI18n();
  const home = useStore(state => state.place === 'home');
  const author = useStore(state => state.author);
  const handle = useHandle((element, { globe: { x, y, r }, wedge }) => {
    fit(element, x - r, y - r, 2 * r, 2 * r);
    // At the start the globe turns freely: what is in front may not be the chosen author.
    const front = home ? wedge : author;
    say(element, front + 1, orbitArena[front].model);
  });
  const enter = () => {
    if (!home) return openAuthor(author);
    stage.studio?.turnGlobe(0);
    go('orbitarium');
  };
  return (
    <div
      ref={handle}
      className="slider is-round"
      data-piece="globe"
      role="slider"
      tabIndex={0}
      aria-label={t.sliders.globe}
      aria-valuemin={1}
      aria-valuemax={orbitArena.length}
      onKeyDown={onKey(step => stage.studio?.turnGlobe(Math.sign(step)), (last, now) => stage.studio?.turnGlobe((last ? orbitArena.length : 1) - now), enter)}
      {...pointsAt({ kind: 'wedge', index: author })}
    />
  );
}

/** Turns the rings along the lap. */
export function RingsHandle() {
  const { t } = useI18n();
  const home = useStore(state => state.place === 'home');
  const handle = useHandle((element, { rings, photo, zone }) => {
    const { x, y, w, h } = rings;
    const [long, short] = home ? ellipseIn(rings) : [w, h];
    fit(element, x + (w - long) / 2, y + (h - short) / 2, long, short, home ? LEAN : 0);
    say(element, photo + 1, t.sliders.at(t.racing.zoneNames[zone], photo + 1, PHOTOS));
  });
  return (
    <div
      ref={handle}
      className={`slider ${home ? 'is-round' : ''}`}
      data-piece="rings"
      role="slider"
      tabIndex={0}
      aria-label={t.sliders.rings}
      aria-valuemin={1}
      aria-valuemax={PHOTOS}
      onKeyDown={onKey(step => stage.studio?.turnRings(step), last => stage.studio?.turnRings((last ? PHOTOS - 1 : 0) - stage.stop), home ? () => go('racing') : undefined)}
    />
  );
}

/** Turns the open planet to the sides and towards the visitor. */
export function PlanetHandle() {
  const { t } = useI18n();
  const body = useStore(state => state.body);
  const handle = useHandle((element, { globe: { x, y, r }, spin: { turn, tilt } }) => {
    fit(element, x - r, y - r, 2 * r, 2 * r);
    say(element, turn, t.sliders.degrees(turn, tilt));
  });
  return (
    <div
      ref={handle}
      className="slider is-round"
      data-piece="planet"
      role="slider"
      tabIndex={0}
      aria-label={t.sliders.planet[body]}
      aria-valuemin={-180}
      aria-valuemax={180}
      onKeyDown={onPush((across, up) => stage.studio?.turnPlanet(across * PLANET_STEP, up * -PLANET_STEP), () => stage.studio?.resetPlanet())}
      {...pointsAt({ kind: 'planet' })}
    />
  );
}

/** px that the two lines of the focus take around a handle, and from there to the edge of the page. */
const FOCUS = 12;
/** Moves the lamp around the table and over it. In every place. */
export function LightHandle() {
  const { t } = useI18n();
  const live = useLive();
  /** Open table for it, looked for when the keyboard comes. */
  const open = useRef<Point | null>(null);
  const last = useRef<Frame | null>(null);
  const follow = (element: HTMLElement, frame: Frame) => {
    last.current = frame;
    const { globe: { x, y, r }, light: { around, height } } = frame;
    if (document.activeElement !== element) open.current = null;
    else if (!open.current && frame.there[getState().place] === 1) {
      // Over the shadow of the rings, between the globe and the text, or as close to there as nothing is in the way.
      const place = getState().place;
      const size = TARGET + 2 * FOCUS;
      const best = { x: x - 1.9 * r - size / 2, y: y + (place === 'archive' ? 3.3 : 1.55) * r - size / 2 };
      const room = measureRoom(place, frame);
      const from = [{ x: clamp(best.x, 0, room.page.w - size), y: clamp(best.y, 0, room.page.h - size) }];
      // Where the papers cover the whole table it stands on one of them, and still over no word.
      open.current = findOpen({ w: size, h: size }, from, room) ?? findOpen({ w: size, h: size }, from, { ...room, model: [] });
    }
    const spot = open.current ?? { x: 0, y: window.innerHeight - TARGET - 2 * FOCUS };
    fit(element, spot.x + FOCUS, spot.y + FOCUS, TARGET, TARGET);
    say(element, Math.round(around), t.sliders.sun(Math.round(around), Math.round(height)));
  };
  const handle = useHandle(follow);
  // Another window, or words that have only now come in.
  const again = useEffectEvent(() => {
    open.current = null;
    if (handle.current && last.current) follow(handle.current, last.current);
  });
  useEffect(() => {
    const events = new AbortController();
    for (const type of ['resize', 'animationend']) window.addEventListener(type, () => again(), { signal: events.signal });
    return () => events.abort();
  }, []);
  if (!live) return null;
  const push = (across: number, up: number) => {
    stage.studio?.moveLight(across * LIGHT_STEP[0], up * LIGHT_STEP[1]);
  };
  return (
    <div
      ref={handle}
      className="slider is-round"
      data-piece="light"
      role="slider"
      tabIndex={0}
      aria-label={t.sliders.light}
      aria-valuemin={LIMITS.around[0]}
      aria-valuemax={LIMITS.around[1]}
      onKeyDown={onPush(push, () => stage.studio?.resetLight())}
      {...pointsAt({ kind: 'table' })}
    />
  );
}
