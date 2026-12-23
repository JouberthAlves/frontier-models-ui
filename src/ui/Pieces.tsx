import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/i18n';
import { prefersPortrait } from '../lib/motion';
import { useStore } from '../state/store';
import type { Frame } from '../studio/types';
import { GlobeHandle, LightHandle, RingsHandle } from './Handles';
import { stage, useLive } from './stage';

const MOVED = 'fm-light';

function wasMoved(): boolean {
  try {
    return window.localStorage.getItem(MOVED) !== null;
  } catch {
    return false;
  }
}

/** Where the hint of the light goes, on the table: by its right end: over the shadow of the rings, up to the base or, in
 *  an upright window, between the base and the name, on the side the name leaves free. */
function hintSpot({ rings, globe }: Frame) {
  if (!prefersPortrait()) return { x: rings.x + 0.21 * rings.w, y: rings.y + 1.27 * rings.h };
  const name = document.querySelector('.home__name')?.getBoundingClientRect().top ?? window.innerHeight;
  return { x: window.innerWidth - 18, y: Math.min(globe.y + 2.95 * globe.r, name - 14) };
}

/** The tags that stand by the pieces at the start, their handles for the keyboard, and the light, which is everywhere. */
export function Pieces() {
  const { t } = useI18n();
  const live = useLive();
  const home = useStore(state => state.place === 'home');
  const [moved, setMoved] = useState(wasMoved);
  const crank = useRef<HTMLButtonElement>(null);
  const hint = useRef<HTMLParagraphElement>(null);

  useEffect(
    () =>
      stage.follow(frame => {
        if (hint.current) {
          const { x, y } = hintSpot(frame);
          hint.current.style.transform = `translate(${x}px, ${y}px)`;
        }
        if (crank.current) crank.current.style.transform = `translate(${frame.crank.x}px, ${frame.crank.y}px)`;
      }),
    // The tags come and go: the new ones need their place right away.
    [home, live, moved]
  );

  const forget = () => {
    setMoved(true);
    try {
      window.localStorage.setItem(MOVED, '1');
    } catch {
      /* storage blocked: the hint comes back on the next visit */
    }
  };
  useEffect(() => stage.listen(event => event.type === 'drag' && event.piece === 'light' && forget()), []);

  if (!live) return null;
  return (
    <>
      {home && <GlobeHandle />}
      {home && <RingsHandle />}
      <LightHandle onLight={forget} />
      {home && (
        <button
          ref={crank}
          type="button"
          className="crank"
          aria-label={t.home.crankLabel}
          onClick={() => stage.studio?.turnCrank(1)}
          onFocus={event => event.currentTarget.matches(':focus-visible') && stage.studio?.point({ kind: 'crank' })}
          onBlur={() => stage.studio?.point(null)}
        >
          <span className="tag appear">{t.home.crank}</span>
        </button>
      )}
      {home && !moved && (
        <p ref={hint} className="light-hint">
          <span className="tag appear is-late">{t.home.light}</span>
        </p>
      )}
    </>
  );
}
