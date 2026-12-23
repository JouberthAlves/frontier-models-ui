import { lazy, Suspense, useEffect, useState } from 'react';
import { useI18n } from './i18n/i18n';
import { insist } from './lib/images';
import { goUp, parentOf, useStore } from './state/store';
import { useVersion } from './state/version';
import { Guide } from './ui/Guide';
import { nameOf } from './ui/heading';
import { Prints } from './ui/archive/Prints';
import { Language } from './ui/Language';
import { Navigation } from './ui/Navigation';
import { Notice } from './ui/Notice';
import { Pieces } from './ui/Pieces';
import { PAGES } from './ui/places';
import { Sheets } from './ui/prompts/Sheets';
import { useStage } from './ui/useStage';

/** The room of whoever has no GPU: it is not downloaded by anybody else. */
const StillRoom = lazy(() => insist(() => import('./ui/still/Room')).then(room => room ?? { default: () => <></> }));

export default function App() {
  const i18n = useI18n();
  const { t } = i18n;
  const state = useStore(current => current);
  const { place } = state;
  const still = useVersion() === 'still';
  const { canvas, title, column, arrived } = useStage(t.entry.count);
  /** Where the visitor comes from: the words wait until the model has crossed the page. */
  const [trip, setTrip] = useState({ place, from: place });
  if (trip.place !== place) setTrip({ place, from: trip.place });

  // The same model has a game and a solar system: their tabs say which one it is.
  const parent = parentOf(place);
  const tab = place === 'home' ? t.meta.title : `${nameOf(state, i18n)}${parent === 'home' ? '' : `, ${t.places[parent]}`} · Frontier Models`;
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
      <canvas ref={canvas} className="studio" aria-hidden="true" hidden={still} />
      {still && (
        <Suspense fallback={null}>
          <StillRoom />
        </Suspense>
      )}
      <Navigation />
      <main>
        <Page key={place} titleRef={title} columnRef={column} />
        <Sheets />
        <Prints />
      </main>
      <Language />
      <Guide arrived={arrived} />
      <Pieces />
      <Notice arrived={arrived} />
    </div>
  );
}
