import { useEffect, type RefObject } from 'react';
import { orbitArena, racingArena } from '../data/archive';
import { arenaTracks } from '../data/tracks';
import { useI18n } from '../i18n/i18n';
import { lapFraction, toggleLap, useLapSound } from '../state/lapSound';
import { useStore } from '../state/store';
import { ExternalLink } from './controls/ExternalLink';
import { nameOf } from './heading';
import { stage } from './stage';

interface SimpleProps {
  titleRef: RefObject<HTMLHeadingElement | null>;
  columnRef: RefObject<HTMLElement | null>;
}

/** The places still to come: a title, a line and what opens the project. */
export function Simple({ titleRef, columnRef }: SimpleProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const state = useStore(current => current);
  const { place, game, author } = state;
  const run = place === 'race' ? racingArena[game] : place === 'author' ? orbitArena[author] : null;
  const lines: Record<string, string> = {
    race: arenaTracks[game].name,
    orbitarium: t.home.orbitarium(orbitArena.length),
    author: t.author.line(t.author.bodyNames[state.body]),
    prompts: t.prompts.line,
    archive: t.archive.line
  };
  return (
    <section ref={columnRef} className="column arrives">
      <h1 ref={titleRef} className="place-title" tabIndex={-1}>
        {nameOf(state, i18n)}
      </h1>
      <p>{lines[place]}</p>
      {run && (
        <div className="actions">
          {run.liveUrl && (
            <ExternalLink className="button is-strong" href={run.liveUrl}>
              {place === 'race' ? t.race.play : t.actions.open}
            </ExternalLink>
          )}
          {place === 'race' && run.audio && <Listen game={game} />}
        </div>
      )}
    </section>
  );
}

function Listen({ game }: { game: number }) {
  const { t } = useI18n();
  const playing = useLapSound() !== null;
  // The rings run the lap that is being heard.
  useEffect(() => {
    if (!playing) return;
    let request = requestAnimationFrame(function step() {
      stage.studio?.follow(lapFraction());
      request = requestAnimationFrame(step);
    });
    return () => {
      cancelAnimationFrame(request);
      stage.studio?.follow(null);
    };
  }, [playing]);
  return (
    <button type="button" className="button" onClick={() => toggleLap(game)}>
      {playing ? t.race.pause : t.race.listen}
    </button>
  );
}
