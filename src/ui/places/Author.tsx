import { useRef, useState } from 'react';
import { archive, orbitArena, promptKeys } from '../../data/archive';
import { useI18n } from '../../i18n/i18n';
import { formatRoute } from '../../state/routes';
import { BODIES, getState, setBody, useStore } from '../../state/store';
import '../../styles/places/author.css';
import { Compare } from '../controls/Compare';
import { ExternalLink } from '../controls/ExternalLink';
import { PlanetHandle } from '../Handles';
import { useFrame } from '../lay';
import { WayUp } from '../Navigation';
import { Names } from '../orbitarium/Names';
import { stage } from '../stage';
import type { PlaceProps } from './props';

/** An open Orbitarium: one planet of it on the stand, or half of it beside the same half of another one. */
export function Author({ titleRef, columnRef }: PlaceProps) {
  const { t } = useI18n();
  const author = useStore(state => state.author);
  const other = useStore(state => state.other);
  const body = useStore(state => state.body);
  /** Whose list of names is open: with another author in its place, nobody's. */
  const [chooser, setChooser] = useState<number | null>(null);
  const choosing = chooser === author;
  const { model, liveUrl, sourceUrl, prompt } = orbitArena[author];
  const name = t.author.bodyNames[body];
  const asked = promptKeys.find(key => key === prompt) ?? archive.benchmarks.orbitarium.currentPrompt;
  return (
    <>
      <section ref={columnRef} className={`column author arrives ${choosing ? 'is-choosing' : ''} ${other === null ? '' : 'is-pair'}`}>
        <WayUp />
        <h1 ref={titleRef} className="place-title" tabIndex={-1}>
          {model}
        </h1>
        <p className="author__line">{other === null ? t.author.line(name) : t.author.pair(name)}</p>
        <Turn />
        {!choosing && liveUrl && (
          <div className="actions">
            <ExternalLink className="button is-strong" href={liveUrl}>
              {t.actions.open}
            </ExternalLink>
          </div>
        )}
        <div className="author__links">
          {!choosing && sourceUrl && (
            <ExternalLink className="link" href={sourceUrl}>
              {t.actions.code}
            </ExternalLink>
          )}
          {!choosing && asked && (
            <a className="link" href={formatRoute({ ...getState(), place: 'prompts', prompt: asked })}>
              {t.actions.asked}
            </a>
          )}
          <Compare key={author} arena={orbitArena} open={author} other={other} onOpen={open => setChooser(open ? author : null)} />
        </div>
        <Names label={t.author.bodies} className="author__bodies" items={BODIES.map(id => ({ id, name: t.author.bodyNames[id] }))} chosen={body} choose={setBody} />
      </section>
      {other !== null && <Sides left={model} right={orbitArena[other].model} />}
      <PlanetHandle />
    </>
  );
}

/** Says that the planet turns, and once it was turned, how to put it back. */
function Turn() {
  const { t } = useI18n();
  const [turned, setTurned] = useState(false);
  useFrame(({ spin }) => setTurned(Math.abs(spin.turn) > 1 || Math.abs(spin.tilt) > 1));
  // The button goes away as the planet arrives: the focus goes on to the planet.
  const reset = () => {
    stage.studio?.resetPlanet();
    document.querySelector<HTMLElement>('.slider')?.focus({ preventScroll: true });
  };
  if (!turned) return <p className="author__turn">{t.author.drag}</p>;
  return (
    <button type="button" className="link author__turn" onClick={reset}>
      {t.author.reset}
    </button>
  );
}

/** px between the names and the globe, and the least from the top of the page: there is the line of the menu. */
const OVER = 10;
const TOP = 54;

/** The names of the two halves, over the globe, one to each side of the rib. */
function Sides({ left, right }: { left: string; right: string }) {
  const names = useRef<HTMLDivElement>(null);
  useFrame(({ globe, crown }) => {
    if (!names.current) return;
    const { offsetWidth, offsetHeight, style } = names.current;
    style.transform = `translate(${globe.x - offsetWidth / 2}px, ${Math.max(TOP, crown - OVER - offsetHeight)}px)`;
  });
  return (
    <div ref={names} className="sides">
      <span className="appear">{left}</span>
      <span className="appear">{right}</span>
    </div>
  );
}
