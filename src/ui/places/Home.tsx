import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { orbitArena, racingArena } from '../../data/archive';
import { useI18n } from '../../i18n/i18n';
import { formatRoute } from '../../state/routes';
import { getState } from '../../state/store';
import type { Section, Target } from '../../studio/types';
import { stage } from '../stage';
import type { PlaceProps } from './props';

const SECTIONS: Section[] = ['racing', 'orbitarium', 'prompts', 'archive'];
/** Where a click on each piece leads: the menu follows the hand on the model too. */
const LEADS_TO: Partial<Record<Target['kind'], Section>> = { ring: 'racing', wedge: 'orbitarium', planet: 'orbitarium', drawer: 'prompts' };

export function Home({ titleRef, columnRef }: PlaceProps) {
  const { t } = useI18n();
  const [section, setSection] = useState<Section>('racing');
  /** In an upright window the tag only shows while something is pointed at: at rest it would look like an open tab. */
  const [pointed, setPointed] = useState(false);
  const menu = useRef<HTMLUListElement>(null);
  const tag = useRef<HTMLSpanElement>(null);

  // The cream tag stands behind the item in focus, whatever its width in this language and window.
  useLayoutEffect(() => {
    const place = () => {
      const item = menu.current?.querySelector<HTMLElement>(`[data-section=${section}]`);
      if (!item || !tag.current) return;
      tag.current.style.width = `${item.offsetWidth}px`;
      tag.current.style.transform = `translate(${item.offsetLeft}px, ${item.offsetTop}px)`;
    };
    place();
    const sizes = new ResizeObserver(place);
    menu.current?.querySelectorAll('a').forEach(item => sizes.observe(item));
    return () => sizes.disconnect();
  }, [section]);

  useEffect(
    () =>
      stage.listen(event => {
        if (event.type !== 'hover') return;
        const next = event.target && LEADS_TO[event.target.kind];
        if (next) setSection(next);
        setPointed(Boolean(next));
      }),
    []
  );
  useEffect(() => () => stage.studio?.hint(null), []);

  const answer = (next: Section | null) => {
    if (next) setSection(next);
    setPointed(next !== null);
    stage.studio?.hint(next);
  };

  const helper: Record<Section, string> = {
    racing: t.home.racing(racingArena.length),
    orbitarium: t.home.orbitarium(orbitArena.length),
    prompts: t.home.prompts,
    archive: t.home.archive
  };
  return (
    <section className="home">
      <div ref={columnRef as RefObject<HTMLDivElement | null>} className="home__name">
        {/* Two words apart: the name of the entry lands on them. */}
        <h1 ref={titleRef} className="title" tabIndex={-1}>
          {t.places.home.split(' ').map((word, i) => (
            <span key={word}>{i ? ` ${word}` : word}</span>
          ))}
        </h1>
        <p className="home__line appear">{t.home.line(racingArena.length + orbitArena.length)}</p>
      </div>
      <p className="home__made appear">{t.home.made}</p>
      <nav className="menu appear" aria-label={t.sections} onPointerLeave={() => answer(null)}>
        <span ref={tag} className={`menu__tag ${pointed ? 'is-pointed' : ''}`} aria-hidden="true" />
        <ul ref={menu}>
          {SECTIONS.map(item => (
            <li key={item}>
              <a
                href={formatRoute({ ...getState(), place: item })}
                data-section={item}
                aria-describedby={item === section ? 'menu-helper' : undefined}
                onPointerEnter={event => event.pointerType === 'mouse' && answer(item)}
                onPointerDown={() => setSection(item)}
                onFocus={event => event.currentTarget.matches(':focus-visible') && answer(item)}
                onBlur={() => answer(null)}
              >
                {t.places[item]}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <p id="menu-helper" className="home__helper appear">
        {helper[section]}
      </p>
    </section>
  );
}
