import { useRef, useState, type RefObject } from 'react';
import { archive, orbitArena, promptKeys } from '../../data/archive';
import { useI18n } from '../../i18n/i18n';
import { formatRoute } from '../../state/routes';
import { BODIES, compareWith, getState, openAuthor, setBody, useStore } from '../../state/store';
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
        <div className="author__acts">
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
        </div>
        <Names label={t.author.bodies} className="author__bodies" items={BODIES.map(id => ({ id, name: t.author.bodyNames[id] }))} chosen={body} choose={setBody} />
      </section>
      {other !== null && <Sides left={author} right={other} title={titleRef} />}
      <PlanetHandle />
    </>
  );
}

/** Says that the planet turns, and once it was turned, how to put it back. Both are always there, one of them out of sight:
 *  the text keeps its size, and the planet does not jump in the hand. */
function Turn() {
  const { t } = useI18n();
  const [turned, setTurned] = useState(false);
  useFrame(({ spin }) => setTurned(Math.abs(spin.turn) > 1 || Math.abs(spin.tilt) > 1));
  // The button goes away as the planet arrives: the focus goes on to the planet.
  const reset = () => {
    stage.studio?.resetPlanet();
    document.querySelector<HTMLElement>('.slider')?.focus({ preventScroll: true });
  };
  return (
    <div className={`author__turn ${turned ? 'is-turned' : ''}`}>
      <p>{t.author.drag}</p>
      <button type="button" className="link" onClick={reset}>
        {t.author.reset}
      </button>
    </div>
  );
}

/** px between the names and the globe, from the top of the page, where the line of the menu is, and to its right edge. */
const OVER = 10;
const TOP = 54;
const EDGE = 12;

/** The names of the two halves, over the globe, one to each side of the rib. Each one leaves its author alone there. */
function Sides({ left, right, title }: { left: number; right: number; title: RefObject<HTMLHeadingElement | null> }) {
  const { t } = useI18n();
  const names = useRef<HTMLDivElement>(null);
  useFrame(({ globe, crown }) => {
    const [first, last] = names.current?.querySelectorAll('button') ?? [];
    if (!names.current || !first || !last) return;
    const [letters, half] = [first.lastElementChild as HTMLElement, names.current.offsetWidth / 2];
    // Their gap follows the rib, up to where the second name would leave the page.
    const over = last.offsetLeft + last.offsetWidth - half;
    const x = Math.min(globe.x, window.innerWidth - EDGE - over);
    const y = Math.max(TOP, crown - OVER - letters.offsetHeight) - (first.offsetHeight - letters.offsetHeight) / 2;
    names.current.style.transform = `translate(${x - half}px, ${y}px)`;
  });
  const alone = (author: number) => {
    const { body } = getState();
    if (author === left) compareWith(null);
    else {
      openAuthor(author);
      setBody(body);
    }
    title.current?.focus({ preventScroll: true });
  };
  return (
    <div ref={names} className="sides">
      {[left, right].map(author => (
        <button key={author} type="button" className="link appear" onClick={() => alone(author)}>
          <span className="hidden">{t.author.alone} </span>
          <span>{orbitArena[author].model}</span>
        </button>
      ))}
    </div>
  );
}
