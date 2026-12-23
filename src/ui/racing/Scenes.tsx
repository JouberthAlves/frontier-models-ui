import { useEffect } from 'react';
import type { Run } from '../../data/archive';
import { NIGHT_SCENES, sceneName } from '../../data/scenes';
import { useI18n } from '../../i18n/i18n';
import { prefersReducedMotion } from '../../lib/motion';
import { setScene } from '../../state/store';
import { useTag } from '../useTag';

/** The fixed scenes of a game, by name, under the print: choosing one lays its photo on the pile. */
export function Scenes({ run, scene }: { run: Run; scene: number | null }) {
  const { t, lang } = useI18n();
  const { list, tag } = useTag<HTMLDivElement>(scene);
  // In an upright window they are one line that goes on past its end: the chosen one stays in sight.
  useEffect(() => {
    const item = list.current?.querySelector<HTMLElement>(`[data-item="${scene}"]`);
    if (item && list.current) list.current.scrollTo({ left: item.offsetLeft - (list.current.clientWidth - item.offsetWidth) / 2, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [list, scene]);
  const numbers = (run.scenes ?? []).map(({ n }) => n);
  const groups = [
    { name: t.race.day, scenes: numbers.filter(n => !NIGHT_SCENES.includes(n)) },
    { name: t.race.night, scenes: numbers.filter(n => NIGHT_SCENES.includes(n)) }
  ].filter(({ scenes }) => scenes.length);
  if (!groups.length) return null;
  return (
    <div
      ref={list}
      className="scenes"
      data-covers="bottom"
      role="group"
      aria-label={t.race.scenes}
      // A wheel that only goes up and down still gets to the end of the line.
      onWheel={event => {
        event.currentTarget.scrollLeft += event.deltaY;
      }}
    >
      <span ref={tag} className={`scenes__tag ${scene === null ? 'is-gone' : ''}`} aria-hidden="true" />
      {groups.map(({ name, scenes }) => (
        <div key={name} className="scenes__group">
          <p className="scenes__name" aria-hidden="true">
            {name}
          </p>
          <ul aria-label={name}>
            {scenes.map(n => (
              <li key={n}>
                <button type="button" data-item={n} aria-pressed={n === scene} onClick={() => setScene(n === scene ? null : n)}>
                  {sceneName(lang, n)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
