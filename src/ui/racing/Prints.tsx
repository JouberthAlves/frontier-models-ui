import { useRef, type KeyboardEvent } from 'react';
import { racingArena } from '../../data/archive';
import { sceneName } from '../../data/scenes';
import { useI18n } from '../../i18n/i18n';
import { PHOTOS } from '../../lib/lap';
import { useStore } from '../../state/store';
import type { Slab } from '../../studio/types';
import { lay, useFrame } from '../lay';
import { stage } from '../stage';

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 };

/** The large prints for the keyboard, and the name of each one while there are two. */
export function Prints({ pass }: { pass: (photos: number) => void }) {
  const { t, lang } = useI18n();
  const game = useStore(state => state.game);
  const other = useStore(state => state.other);
  const scene = useStore(state => state.scene);
  const handle = useRef<HTMLDivElement>(null);
  const names = useRef<(HTMLSpanElement | null)[]>([]);
  const place = (element: HTMLElement | null, slab: Slab) => {
    if (!element) return;
    lay(element, slab);
    element.style.opacity = slab.there > 0.98 ? '' : '0';
  };
  useFrame(({ prints, photo, zone }) => {
    prints.forEach((slab, k) => place(names.current[k], slab));
    if (!handle.current) return;
    lay(handle.current, prints[0]);
    const text = scene !== null ? sceneName(lang, scene) : t.sliders.at(t.racing.zoneNames[zone], photo + 1, PHOTOS);
    if (handle.current.getAttribute('aria-valuetext') === text) return;
    handle.current.setAttribute('aria-valuenow', String(photo + 1));
    handle.current.setAttribute('aria-valuetext', text);
  });
  const onKey = (event: KeyboardEvent) => {
    const step = STEPS[event.key];
    if (step) pass(step);
    else if (event.key === 'Home') pass(-stage.stop);
    else if (event.key === 'End') pass(PHOTOS - 1 - stage.stop);
    else return;
    event.preventDefault();
  };
  return (
    <>
      <div ref={handle} className="slider" data-piece="print" role="slider" tabIndex={0} aria-label={t.race.pass} aria-valuemin={1} aria-valuemax={PHOTOS} onKeyDown={onKey} />
      {other !== null &&
        [game, other].map((one, k) => (
          <span
            key={k}
            ref={element => {
              names.current[k] = element;
            }}
            className="print-name"
            // Until its print is there, and `place` says so.
            style={{ opacity: 0 }}
          >
            <span className="tag">{racingArena[one].model}</span>
          </span>
        ))}
    </>
  );
}
