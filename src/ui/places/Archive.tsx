import { useRef } from 'react';
import { useI18n } from '../../i18n/i18n';
import '../../styles/places/archive.css';
import { useFrame } from '../lay';
import type { PlaceProps } from './props';

/** The table from above, with the old runs on it. What is written on the prints is in `Prints`. */
export function Archive({ titleRef, columnRef }: PlaceProps) {
  const { t } = useI18n();
  const ink = useRef<HTMLDivElement>(null);
  useFrame(({ pitch, part }) => {
    if (ink.current) ink.current.style.transform = pitch && part ? `translateX(${-part * pitch}px)` : '';
  });
  return (
    <section ref={columnRef} className="archive arrives">
      <div ref={ink}>
        <h1 ref={titleRef} tabIndex={-1}>
          {t.archive.title}
        </h1>
        <p>
          {t.home.archive} <span>{t.archive.next.racing} {t.archive.next.orbitarium}</span>
        </p>
      </div>
    </section>
  );
}
