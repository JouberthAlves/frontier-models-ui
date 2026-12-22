import { useEffect, useRef, type KeyboardEvent } from 'react';
import { orbitArena } from '../data/archive';
import { PHOTOS, TILT_Z } from '../dome/geometry';
import { useI18n } from '../i18n/i18n';
import type { Frame } from '../dome/types';
import { go, openAuthor, setAuthor, useStore } from '../state/store';
import { room } from './room';

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 };

/** Degrees of the open planet per arrow: to the right, and its north to the viewer. */
const TURNS: Record<string, [number, number]> = { ArrowRight: [15, 0], ArrowLeft: [-15, 0], ArrowDown: [0, 15], ArrowUp: [0, -15] };

/** The globe, the rings and the open planet for the keyboard: invisible handles over the pieces, which the mouse ignores. */
export function Sliders() {
  const { t } = useI18n();
  const author = useStore(state => state.author);
  const body = useStore(state => state.body);
  const globe = useRef<HTMLDivElement>(null);
  const rings = useRef<HTMLDivElement>(null);
  const planet = useRef<HTMLDivElement>(null);
  const photo = useRef(-1);

  useEffect(
    () =>
      room.follow(frame => {
        if (!globe.current || !rings.current) return;
        turnTo(planet.current, frame, t.sliders.degrees);
        const { x, y, r } = frame.globe;
        const still = r === 0;
        if (still && (document.activeElement === globe.current || document.activeElement === rings.current)) document.querySelector('h1')?.focus({ preventScroll: true });
        globe.current.hidden = rings.current.hidden = still;
        if (still) return;
        fit(globe.current, x - r, y - r, 2 * r, 2 * r);
        fit(rings.current, frame.rings.x, frame.rings.y + 0.08 * frame.rings.w, frame.rings.w, frame.rings.h, `rotate(${-TILT_Z}rad) scale(1.1)`);
        if (frame.photo === photo.current) return;
        photo.current = frame.photo;
        rings.current.setAttribute('aria-valuenow', String(frame.photo + 1));
        rings.current.setAttribute('aria-valuetext', t.sliders.at(t.racing.zoneNames[frame.zone], frame.photo + 1, PHOTOS));
      }),
    [t]
  );

  const onKey = (turn: (step: number) => void, toEnd: (last: boolean, now: number) => void, enter: () => void) => (event: KeyboardEvent) => {
    const step = STEPS[event.key];
    if (step) turn(step);
    else if (event.key === 'Home' || event.key === 'End') toEnd(event.key === 'End', Number(event.currentTarget.getAttribute('aria-valuenow')));
    else if (event.key === 'Enter' || event.key === ' ') enter();
    else return;
    event.preventDefault();
  };

  return (
    <>
      <div
        ref={globe}
        hidden
        className="slider"
        role="slider"
        tabIndex={0}
        aria-label={t.sliders.globe}
        aria-valuemin={1}
        aria-valuemax={orbitArena.length}
        aria-valuenow={author + 1}
        aria-valuetext={orbitArena[author].model}
        onKeyDown={onKey(
          step => setAuthor(author + Math.sign(step)),
          last => setAuthor(last ? orbitArena.length - 1 : 0),
          () => openAuthor(author)
        )}
      />
      <div
        ref={rings}
        hidden
        className="slider"
        role="slider"
        tabIndex={0}
        aria-label={t.sliders.rings}
        aria-valuemin={1}
        aria-valuemax={PHOTOS}
        onKeyDown={onKey(
          step => room.dome?.turnRings(step),
          (last, now) => room.dome?.turnRings((last ? PHOTOS : 1) - now),
          () => go('racing')
        )}
      />
      <div
        ref={planet}
        hidden
        className="slider"
        role="slider"
        tabIndex={0}
        aria-label={t.sliders.planet[body]}
        aria-valuemin={-180}
        aria-valuemax={180}
        onKeyDown={event => {
          const turn = TURNS[event.key];
          if (turn) room.dome?.turnPlanet(...turn);
          else if (event.key === 'Home') room.dome?.turnPlanet();
          else return;
          event.preventDefault();
        }}
      />
    </>
  );
}

/** Follows the disc of the open planet. */
function turnTo(handle: HTMLElement | null, { planet, spin }: Frame, degrees: (turn: number, tilt: number) => string) {
  if (!handle) return;
  if (!spin.r && document.activeElement === handle) document.querySelector('h1')?.focus({ preventScroll: true });
  handle.hidden = !spin.r;
  if (!spin.r) return;
  fit(handle, planet.x - spin.r, planet.y - spin.r, 2 * spin.r, 2 * spin.r);
  const text = degrees(spin.turn, spin.tilt);
  if (handle.getAttribute('aria-valuetext') === text) return;
  handle.setAttribute('aria-valuenow', String(spin.turn));
  handle.setAttribute('aria-valuetext', text);
}

function fit({ style }: HTMLElement, x: number, y: number, w: number, h: number, turn = '') {
  style.transform = `translate(${x}px, ${y}px) ${turn}`;
  style.width = `${w}px`;
  style.height = `${h}px`;
}
