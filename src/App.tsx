import { lazy, Suspense, useEffect, useState } from 'react';
import { useI18n } from './i18n/i18n';
import { insist } from './lib/images';
import { getState, goUp, parentOf, useStore } from './state/store';
import { useVersion } from './state/version';
import { Guide } from './ui/Guide';
import { nameOf } from './ui/heading';
import { Prints } from './ui/archive/Prints';
import { Language } from './ui/Language';
import { Leaving } from './ui/Leaving';
import { Navigation } from './ui/Navigation';
import { Notice } from './ui/Notice';
import { Pieces } from './ui/Pieces';
import { PAGES } from './ui/places';
import { Sheets } from './ui/prompts/Sheets';
import { useStage } from './ui/useStage';

/** The room of whoever has no GPU: it is not downloaded by anybody else. */
const StillRoom = lazy(() => insist(() => import('./ui/still/Room')).then(room => room ?? { default: () => <></> }));

/** ms that a spoken text stays: read once, and gone before somebody finds it on the page. */
const SPOKEN = 4000;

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

  // Whoever walks the menu with the keyboard stays on it: the new place is said, for nothing else would.
  const [said, setSaid] = useState('');
  useEffect(() => {
    const start = window.setTimeout(() => document.activeElement?.closest('.rows') && setSaid(nameOf(getState(), i18n)), 200);
    const end = window.setTimeout(() => setSaid(''), SPOKEN);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(end);
    };
    // Said when the place changes, not when the language does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place]);

  const Page = PAGES[place];
  return (
    <div className={`ui ${arrived ? '' : 'is-waiting'}`} data-place={place} data-from={trip.from}>
      <canvas ref={canvas} className="studio" aria-hidden="true" hidden={still} />
      {still && (
        <Suspense fallback={null}>
          <StillRoom />
        </Suspense>
      )}
      <header>
        <Navigation />
        <Language />
      </header>
      <main>
        <Leaving key={place} text={column}>
          <Page titleRef={title} columnRef={column} />
        </Leaving>
        <Sheets />
        <Prints />
        <Pieces />
      </main>
      <Guide arrived={arrived} />
      <p className="hidden" role="status">
        {said}
      </p>
      <Notice arrived={arrived} />
    </div>
  );
}
