import { useEffect, useRef } from 'react';
import { useI18n } from '../i18n/i18n';
import { useStore } from '../state/store';
import { GlobeHandle, LightHandle, RingsHandle } from './Handles';
import { stage, useLive } from './stage';

/** The tag that stands by the crank at the start, the handles of the pieces for the keyboard, and the light, which is
 *  everywhere. */
export function Pieces() {
  const { t } = useI18n();
  const live = useLive();
  const home = useStore(state => state.place === 'home');
  const crank = useRef<HTMLButtonElement>(null);

  useEffect(
    () =>
      stage.follow(frame => {
        if (!crank.current) return;
        const { style } = crank.current;
        style.transform = `translate(${frame.crank.x}px, ${frame.crank.y}px)`;
        style.visibility = '';
      }),
    // The tag comes and goes: the new one needs its place right away.
    [home, live]
  );

  if (!live) return null;
  return (
    <>
      {home && <GlobeHandle />}
      {home && <RingsHandle />}
      <LightHandle />
      {home && (
        <button
          ref={crank}
          type="button"
          className="crank"
          // Until the studio says where the crank is.
          style={{ visibility: 'hidden' }}
          aria-label={t.home.crankLabel}
          onClick={() => stage.studio?.turnCrank(1)}
          onFocus={event => event.currentTarget.matches(':focus-visible') && stage.studio?.point({ kind: 'crank' })}
          onBlur={() => stage.studio?.point(null)}
        >
          <span className="tag appear">{t.home.crank}</span>
        </button>
      )}
    </>
  );
}
