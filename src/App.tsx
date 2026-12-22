import { useEffect } from 'react';
import { hasGpu } from './lib/gpu';
import { useI18n } from './i18n/i18n';
import { goUp, useStore } from './state/store';
import { AuthorActions, OlderActions, RaceActions } from './ui/Actions';
import { Archive } from './ui/Archive';
import { AuthorLabel, AuthorList } from './ui/Authors';
import { Circuits, TrackData } from './ui/Circuits';
import { Console } from './ui/Console';
import { Header } from './ui/Header';
import { headingOf } from './ui/heading';
import { Notice } from './ui/Notice';
import { Prompts } from './ui/Prompts';
import { useLive } from './ui/room';
import { Rows } from './ui/Rows';
import { Sliders } from './ui/Sliders';
import { Bodies, Scenes, Zones } from './ui/Steering';
import { StillRoom } from './ui/StillRoom';
import { Tip } from './ui/Tip';
import { useStage } from './ui/useStage';

export default function App() {
  const i18n = useI18n();
  const { t } = i18n;
  const state = useStore(current => current);
  const live = useLive();
  const { canvas, header, title, strip, base, block, arrived } = useStage(t.entry.count);
  const { place, scene } = state;
  const steered = place === 'racing' || place === 'race' || place === 'author' || place === 'archive';

  const tab = place === 'home' ? t.meta.title : `${headingOf(state, i18n, live).title} · Frontier Models`;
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

  // Before the end of the entry the metal plate covers everything: no still room for who will get the 3D one.
  const still = !live && (arrived || !hasGpu());
  return (
    <div className={`ui ${arrived ? '' : 'is-waiting'} ${still ? 'is-still' : ''} ${place === 'archive' ? 'is-lit' : ''}`} data-place={place}>
      <canvas ref={canvas} className="room" aria-hidden="true" />
      {still && <StillRoom />}
      <Header headerRef={header} titleRef={title} />
      <main>
        <Circuits />
        {place === 'home' && <AuthorLabel blockRef={block} />}
        {(place === 'home' || place === 'racing' || place === 'race') && <Rows />}
        {place === 'racing' && <TrackData blockRef={block} />}
        {place === 'orbitarium' && <AuthorList blockRef={block} />}
        {place === 'prompts' && <Prompts blockRef={block} />}
        {place === 'archive' && <Archive blockRef={block} />}
        <Sliders />
      </main>

      <div className="foot">
        <section ref={strip} className="strip" aria-label={steered ? t.controls : undefined}>
          {place === 'racing' && <Zones />}
          {place === 'race' && (scene === null ? <Zones /> : <Scenes scene={scene} />)}
          {place === 'race' && <RaceActions />}
          {place === 'author' && <Bodies />}
          {place === 'author' && <AuthorActions />}
          {place === 'archive' && <OlderActions />}
        </section>
        <div ref={base}>
          <Notice />
          <Console />
        </div>
      </div>
      <Tip />
    </div>
  );
}
