import { useRef, type KeyboardEvent, type RefObject } from 'react';
import { orbitArena } from '../data/archive';
import { useI18n } from '../i18n/i18n';
import { PHOTOS } from '../lib/lap';
import { go, openAuthor, useStore } from '../state/store';
import type { Frame, Target } from '../studio/types';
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
/** Lean of the rings on screen at the start, in radians. */
const LEAN = 0.24;

function fit({ style }: HTMLElement, x: number, y: number, w: number, h: number, turn = 0) {
  const [across, down] = [Math.max(w, TARGET), Math.max(h, TARGET)];
  style.transform = `translate(${x - (across - w) / 2}px, ${y - (down - h) / 2}px) rotate(${turn}rad)`;
  style.width = `${across}px`;
  style.height = `${down}px`;
}
/** The leaning ellipse that a box was drawn around: its two diameters. */
function ellipseIn({ w, h }: { w: number; h: number }): [number, number] {
  const [c, s] = [Math.cos(LEAN) ** 2, Math.sin(LEAN) ** 2];
  const long = Math.sqrt(Math.max(0, w * w * c - h * h * s) / (c - s));
  const short = Math.sqrt(Math.max(0, h * h * c - w * w * s) / (c - s));
  return [long, short];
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
  const live = useLive();
  const home = useStore(state => state.place === 'home');
  const author = useStore(state => state.author);
  const handle = useHandle((element, { globe: { x, y, r }, wedge }) => {
    fit(element, x - r, y - r, 2 * r, 2 * r);
    // At the start the globe turns freely: what is in front may not be the chosen author.
    const front = home ? wedge : author;
    say(element, front + 1, orbitArena[front].model);
  });
  if (!live) return null;
  const enter = () => {
    if (!home) return openAuthor(author);
    stage.studio?.turnGlobe(0);
    go('orbitarium');
  };
  return (
    <div
      ref={handle}
      className="slider is-round"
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
  const live = useLive();
  const home = useStore(state => state.place === 'home');
  const handle = useHandle((element, { rings, photo, zone }) => {
    const { x, y, w, h } = rings;
    const [long, short] = home ? ellipseIn(rings) : [w, h];
    fit(element, x + (w - long) / 2, y + (h - short) / 2, long, short, home ? LEAN : 0);
    say(element, photo + 1, t.sliders.at(t.racing.zoneNames[zone], photo + 1, PHOTOS));
  });
  if (!live) return null;
  return (
    <div
      ref={handle}
      className={`slider ${home ? 'is-round' : ''}`}
      role="slider"
      tabIndex={0}
      aria-label={t.sliders.rings}
      aria-valuemin={1}
      aria-valuemax={PHOTOS}
      onKeyDown={onKey(step => stage.studio?.turnRings(step), (last, now) => stage.studio?.turnRings((last ? PHOTOS : 1) - now), home ? () => go('racing') : undefined)}
    />
  );
}

/** Turns the open planet to the sides and towards the visitor. */
export function PlanetHandle() {
  const { t } = useI18n();
  const live = useLive();
  const body = useStore(state => state.body);
  const handle = useHandle((element, { globe: { x, y, r }, spin: { turn, tilt } }) => {
    fit(element, x - r, y - r, 2 * r, 2 * r);
    say(element, turn, t.sliders.degrees(turn, tilt));
  });
  if (!live) return null;
  return (
    <div
      ref={handle}
      className="slider is-round"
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

/** Moves the lamp around the table and over it. In every place. */
export function LightHandle({ onLight }: { onLight: () => void }) {
  const { t } = useI18n();
  const live = useLive();
  const handle = useHandle((element, { globe: { x, y, r }, light: { around, height }, there }) => {
    // On the table, over the shadow of the rings, between the globe and the text. Seen from above, past the rings; and
    // never out of the page, even where the model is.
    fit(element, Math.max(8, x - 1.9 * r - TARGET / 2), y + (there.archive > 0.5 ? 3.3 : 1.55) * r - TARGET / 2, TARGET, TARGET);
    say(element, Math.round(around), t.sliders.sun(Math.round(around), Math.round(height)));
  });
  if (!live) return null;
  const push = (across: number, up: number) => {
    stage.studio?.moveLight(across * LIGHT_STEP[0], up * LIGHT_STEP[1]);
    onLight();
  };
  return (
    <div
      ref={handle}
      className="slider is-round"
      role="slider"
      tabIndex={0}
      aria-label={t.sliders.light}
      aria-valuemin={-180}
      aria-valuemax={180}
      onKeyDown={onPush(push, () => stage.studio?.resetLight())}
      {...pointsAt({ kind: 'table' })}
    />
  );
}
