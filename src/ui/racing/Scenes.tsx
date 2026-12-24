import { useEffect, useRef } from 'react';
import { NIGHT_SCENES, sceneName } from '../../data/scenes';
import { useI18n } from '../../i18n/i18n';
import { clamp01 } from '../../lib/math';
import { setScene } from '../../state/store';
import { useFrame } from '../lay';
import { useTag } from '../useTag';
import { centre, Strip } from './Strip';

/** Share of the way to the open game past which the names come up: before it the dark stands are still under them. */
const CLEAR = 0.6;

/** The fixed scenes to choose from, by name, under the print: one of them lays its photo on the pile. */
export function Scenes({ numbers, scene }: { numbers: number[]; scene: number | null }) {
  const { t } = useI18n();
  const root = useRef<HTMLDivElement>(null);
  useFrame(({ there }) => {
    if (root.current) root.current.style.opacity = there.race < 1 ? String(clamp01((there.race - CLEAR) / (1 - CLEAR))) : '';
  });
  useEffect(() => {
    const item = root.current?.querySelector<HTMLElement>(`[data-item="${scene}"]`);
    if (item) centre(item);
  }, [scene]);
  const groups = [
    { name: t.race.day, scenes: numbers.filter(n => !NIGHT_SCENES.includes(n)) },
    { name: t.race.night, scenes: numbers.filter(n => NIGHT_SCENES.includes(n)) }
  ].filter(({ scenes }) => scenes.length);
  if (!groups.length) return null;
  return (
    <div ref={root} className="scenes" data-covers="bottom" role="group" aria-label={t.race.scenes}>
      <Strip className="scenes__all">
        {groups.map(({ name, scenes }) => (
          <Group key={name} name={name} scenes={scenes} scene={scene} />
        ))}
      </Strip>
    </div>
  );
}

function Group({ name, scenes, scene }: { name: string; scenes: number[]; scene: number | null }) {
  const { lang } = useI18n();
  const chosen = scene !== null && scenes.includes(scene) ? scene : null;
  const { list, tag } = useTag<HTMLDivElement>(chosen);
  return (
    <div className="scenes__group">
      <p className="scenes__name" aria-hidden="true">
        {name}
      </p>
      <Strip className="scenes__line" room={list}>
        <span ref={tag} className={`scenes__tag ${chosen === null ? 'is-gone' : ''}`} aria-hidden="true" />
        <ul aria-label={name}>
          {scenes.map(n => (
            <li key={n}>
              <button type="button" data-item={n} aria-pressed={n === scene} onClick={() => setScene(n === scene ? null : n)}>
                {sceneName(lang, n)}
              </button>
            </li>
          ))}
        </ul>
      </Strip>
    </div>
  );
}
