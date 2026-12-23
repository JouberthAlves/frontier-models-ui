import { useEffect, useRef, type KeyboardEvent } from 'react';
import { orbitArena } from '../data/archive';
import { useI18n } from '../i18n/i18n';
import { PHOTOS } from '../lib/lap';
import { go, openAuthor, useStore } from '../state/store';
import type { Frame, Target } from '../studio/types';
import { stage } from './stage';

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 };
/** Two directions in one handle: the light goes around the table and up, the open planet turns and tilts. */
const PUSHES: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
const LIGHT_STEP = [10, 5];
const PLANET_STEP = 15;
/** Smallest side of a handle, in px. */
const TARGET = 44;

/** Lean of the rings on screen at the start, in radians. */
const LEAN = 0.24;

const fit = ({ style }: HTMLElement, x: number, y: number, w: number, h: number, turn = 0) => {
  const [across, down] = [Math.max(w, TARGET), Math.max(h, TARGET)];
  style.transform = `translate(${x - (across - w) / 2}px, ${y - (down - h) / 2}px) rotate(${turn}rad)`;
  style.width = `${across}px`;
  style.height = `${down}px`;
};
/** The leaning ellipse that a box was drawn around: its two diameters. */
function ellipseIn({ w, h }: { w: number; h: number }): [number, number] {
  const [c, s] = [Math.cos(LEAN) ** 2, Math.sin(LEAN) ** 2];
  const long = Math.sqrt(Math.max(0, w * w * c - h * h * s) / (c - s));
  const short = Math.sqrt(Math.max(0, h * h * c - w * w * s) / (c - s));
  return [long, short];
}
const say = (handle: HTMLElement, now: number, text: string) => {
  if (handle.getAttribute('aria-valuetext') === text) return;
  handle.setAttribute('aria-valuenow', String(now));
  handle.setAttribute('aria-valuetext', text);
};

/** The globe, the rings, the open planet and the light for the keyboard: invisible handles over the pieces,
 *  which the mouse ignores. */
export function Sliders({ onLight }: { onLight: () => void }) {
  const { t } = useI18n();
  const place = useStore(state => state.place);
  const home = place === 'home';
  const author = useStore(state => state.author);
  const body = useStore(state => state.body);
  const globe = useRef<HTMLDivElement>(null);
  const rings = useRef<HTMLDivElement>(null);
  const planet = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLDivElement>(null);

  useEffect(
    () =>
      stage.follow((frame: Frame) => {
        const { x, y, r } = frame.globe;
        for (const handle of [globe.current, planet.current]) if (handle) fit(handle, x - r, y - r, 2 * r, 2 * r);
        if (home && globe.current) {
          const front = frame.wedges.reduce((best, { facing }, i) => (facing > frame.wedges[best].facing ? i : best), 0);
          say(globe.current, front + 1, orbitArena[front].model);
        }
        if (planet.current) say(planet.current, frame.spin.turn, t.sliders.degrees(frame.spin.turn, frame.spin.tilt));
        if (rings.current) {
          const { x: left, y: top, w, h } = frame.rings;
          const [long, short] = home ? ellipseIn(frame.rings) : [w, h];
          fit(rings.current, left + (w - long) / 2, top + (h - short) / 2, long, short, home ? LEAN : 0);
          say(rings.current, frame.photo + 1, t.sliders.at(t.racing.zoneNames[frame.zone], frame.photo + 1, PHOTOS));
        }
        if (light.current) {
          // On the table, over the shadow of the rings, between the globe and the text.
          const { around, height } = frame.light;
          fit(light.current, x - 1.9 * r - TARGET / 2, y + 1.55 * r - TARGET / 2, TARGET, TARGET);
          say(light.current, Math.round(around), t.sliders.sun(Math.round(around), Math.round(height)));
        }
      }),
    [t, place, home]
  );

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

  return (
    <>
      {(home || place === 'orbitarium') && (
        <div
          ref={globe}
          className="slider is-round"
          role="slider"
          tabIndex={0}
          aria-label={t.sliders.globe}
          aria-valuemin={1}
          aria-valuemax={orbitArena.length}
          aria-valuenow={author + 1}
          aria-valuetext={orbitArena[author].model}
          onKeyDown={onKey(
            step => stage.studio?.turnGlobe(Math.sign(step)),
            (last, now) => stage.studio?.turnGlobe((last ? orbitArena.length : 1) - now),
            () => {
              if (!home) return openAuthor(author);
              stage.studio?.turnGlobe(0);
              go('orbitarium');
            }
          )}
          {...pointsAt({ kind: 'wedge', index: author })}
        />
      )}
      {(home || place === 'racing' || place === 'race') && (
        <div
          ref={rings}
          className={`slider ${home ? 'is-round' : ''}`}
          role="slider"
          tabIndex={0}
          aria-label={t.sliders.rings}
          aria-valuemin={1}
          aria-valuemax={PHOTOS}
          onKeyDown={onKey(
            step => stage.studio?.turnRings(step),
            (last, now) => stage.studio?.turnRings((last ? PHOTOS : 1) - now),
            home ? () => go('racing') : undefined
          )}
        />
      )}
      {place === 'author' && (
        <div
          ref={planet}
          className="slider is-round"
          role="slider"
          tabIndex={0}
          aria-label={t.sliders.planet[body]}
          aria-valuemin={-180}
          aria-valuemax={180}
          onKeyDown={onPush(
            (across, up) => stage.studio?.turnPlanet(across * PLANET_STEP, up * -PLANET_STEP),
            () => stage.studio?.resetPlanet()
          )}
          {...pointsAt({ kind: 'planet' })}
        />
      )}
      <div
        ref={light}
        className="slider is-round"
        role="slider"
        tabIndex={0}
        aria-label={t.sliders.light}
        aria-valuemin={-180}
        aria-valuemax={180}
        onKeyDown={onPush(
          (across, up) => {
            stage.studio?.moveLight(across * LIGHT_STEP[0], up * LIGHT_STEP[1]);
            onLight();
          },
          () => stage.studio?.resetLight()
        )}
        {...pointsAt({ kind: 'table' })}
      />
    </>
  );
}
