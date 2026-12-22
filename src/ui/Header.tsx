import type { RefObject } from 'react';
import { useI18n, type Lang } from '../i18n/i18n';
import { goUp, parentOf, useStore } from '../state/store';
import { Icon } from './controls/Icon';
import { Toggles } from './controls/Toggles';
import { headingOf } from './heading';
import { useLive } from './room';

const LANGUAGES: { value: Lang; label: string; lang: string }[] = [
  { value: 'pt', label: 'PT', lang: 'pt-BR' },
  { value: 'en', label: 'EN', lang: 'en' }
];

interface HeaderProps {
  headerRef: RefObject<HTMLElement | null>;
  titleRef: RefObject<HTMLHeadingElement | null>;
}

export function Header({ headerRef, titleRef }: HeaderProps) {
  const i18n = useI18n();
  const { t, lang, setLang } = i18n;
  const state = useStore(current => current);
  const live = useLive();
  const { title, line } = headingOf(state, i18n, live);
  const home = state.place === 'home';
  return (
    <>
      <header ref={headerRef} className={`header ${state.other !== null ? 'is-pair' : ''}`}>
        {!home && (
          <button type="button" className="back" onClick={goUp}>
            <Icon name="back" />
            <span className="hidden">{t.back} </span>
            {t.places[parentOf(state.place)]}
          </button>
        )}
        {/* At the start the two words are apart: the name of the entry plate lands on them. */}
        <h1 ref={titleRef} className="title" tabIndex={-1}>
          {home ? title.split(' ').map((word, i) => <span key={word}>{i ? ` ${word}` : word}</span>) : title}
        </h1>
        <p className="header__line appear" aria-live="polite">
          {line}
        </p>
        {home && <p className="header__line appear">{live ? t.home.hint : t.home.hintStill}</p>}
      </header>
      <Toggles className="language appear" label={t.language} value={lang} options={LANGUAGES} onPick={setLang} />
    </>
  );
}
