import { useEffect, useLayoutEffect, useRef } from 'react';
import { useI18n } from '../i18n/i18n';
import { formatRoute } from '../state/routes';
import { getState, parentOf, useStore, type Place } from '../state/store';
import type { Section } from '../studio/types';
import '../styles/navigation.css';
import { Icon } from './controls/Icon';
import { useTag } from './useTag';

const SECTIONS: Section[] = ['racing', 'orbitarium', 'prompts', 'archive'];
const to = (place: Place) => formatRoute({ ...getState(), place });

/** The way to the place above, over the name of an open project. An upright or a low window has it in the row at the top,
 *  and there this one is gone. */
export function WayUp() {
  const { t } = useI18n();
  const up = parentOf(useStore(state => state.place));
  return (
    <a className="way-up" href={to(up)}>
      <Icon name="back" />
      <span className="hidden">{t.back} </span>
      {t.places[up]}
    </a>
  );
}

/** The rows of the inner places: the name and the four parts at the top or, in an upright window, the way back at the
 *  top and the parts at the foot, exactly where the opening has them. They stay while the places change. */
export function Navigation() {
  const { t } = useI18n();
  const place = useStore(state => state.place);
  const home = place === 'home';
  const up = parentOf(place);
  const section = up === 'home' ? place : up;
  const { list, tag } = useTag<HTMLElement>(home ? null : section);
  const root = useRef<HTMLDivElement>(null);

  // The link that led to the start is about to hide: the focus has to go on to the title, not to stay on it.
  useLayoutEffect(() => {
    const focused = document.activeElement;
    if (home && focused instanceof HTMLElement && root.current?.contains(focused)) focused.blur();
  }, [home]);
  useEffect(() => {
    if (!home) document.body.classList.add('was-inside');
  }, [home]);

  return (
    <div ref={root} className={`rows ${home ? 'is-home' : up === 'home' ? '' : 'is-deep'}`}>
      <a className="rows__back" data-covers={home ? undefined : 'top'} href={to(up)}>
        <Icon name="back" />
        <span className="hidden">{t.back} </span>
        <span className="rows__up">{t.places[up]}</span>
      </a>
      <a className="rows__name" href="#/">
        <span className="hidden">{t.back} </span>
        {t.places.home}
      </a>
      <nav ref={list} className="menu rows__menu" data-covers={home ? undefined : 'line'} aria-label={t.sections}>
        <span ref={tag} className="menu__tag is-pointed" aria-hidden="true" />
        <ul>
          {SECTIONS.map(item => (
            <li key={item}>
              <a href={to(item)} data-item={item} aria-current={item === place ? 'page' : item === section ? 'true' : undefined}>
                {t.places[item]}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
