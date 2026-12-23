import { useEffect } from 'react';
import { useI18n } from './i18n/i18n';
import { formatRoute } from './state/routes';
import { getState, goUp, parentOf, useStore } from './state/store';
import { Icon } from './ui/controls/Icon';
import { nameOf } from './ui/heading';
import { Home } from './ui/Home';
import { Language } from './ui/Language';
import { Pieces } from './ui/Pieces';
import { Racing } from './ui/Racing';
import { Simple } from './ui/Simple';
import { useStage } from './ui/useStage';

export default function App() {
  const i18n = useI18n();
  const { t } = i18n;
  const state = useStore(current => current);
  const { place } = state;
  const { canvas, title, column, arrived } = useStage(t.entry.count);

  const tab = place === 'home' ? t.meta.title : `${nameOf(state, i18n)} · Frontier Models`;
  useEffect(() => {
    document.title = tab;
  }, [tab]);

  useEffect(() => {
    if (!arrived || place === 'home') return;
    const up = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) goUp();
    };
    window.addEventListener('keydown', up);
    return () => window.removeEventListener('keydown', up);
  }, [arrived, place]);

  const Place = place === 'home' ? Home : place === 'racing' ? Racing : Simple;
  return (
    <div className={`ui ${arrived ? '' : 'is-waiting'}`} data-place={place}>
      <canvas ref={canvas} className="studio" aria-hidden="true" />
      {place !== 'home' && (
        <a className="back" href={formatRoute({ ...getState(), place: parentOf(place) })}>
          <Icon name="back" />
          <span className="hidden">{t.back} </span>
          {t.places[parentOf(place)]}
        </a>
      )}
      <main>
        <Place key={place} titleRef={title} columnRef={column} />
      </main>
      <Language />
      <Pieces />
    </div>
  );
}
