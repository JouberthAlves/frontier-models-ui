import { useEffect, useState } from 'react';
import { useI18n } from './i18n/i18n';
import { goUp, useStore } from './state/store';
import { nameOf } from './ui/heading';
import { Prints } from './ui/archive/Prints';
import { Language } from './ui/Language';
import { Navigation } from './ui/Navigation';
import { Pieces } from './ui/Pieces';
import { PAGES } from './ui/places';
import { Sheets } from './ui/prompts/Sheets';
import { useStage } from './ui/useStage';

export default function App() {
  const i18n = useI18n();
  const { t } = i18n;
  const state = useStore(current => current);
  const { place } = state;
  const { canvas, title, column, arrived } = useStage(t.entry.count);
  /** Where the visitor comes from: the words wait until the model has crossed the page. */
  const [trip, setTrip] = useState({ place, from: place });
  if (trip.place !== place) setTrip({ place, from: trip.place });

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

  const Page = PAGES[place];
  return (
    <div className={`ui ${arrived ? '' : 'is-waiting'}`} data-place={place} data-from={trip.from}>
      <canvas ref={canvas} className="studio" aria-hidden="true" />
      <Navigation />
      <main>
        <Page key={place} titleRef={title} columnRef={column} />
        <Sheets />
        <Prints />
      </main>
      <Language />
      <Pieces />
    </div>
  );
}
