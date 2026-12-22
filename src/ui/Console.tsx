import { useI18n } from '../i18n/i18n';
import { go, parentOf, useStore } from '../state/store';

const SECTIONS = ['racing', 'orbitarium', 'prompts', 'archive'] as const;

/** The four parts of the site. The button of the current part goes back to the start. */
export function Console() {
  const { t } = useI18n();
  const place = useStore(state => state.place);
  return (
    <nav className="console" aria-label={t.sections}>
      {SECTIONS.map(section => {
        const here = place === section || parentOf(place) === section;
        return (
          <button key={section} type="button" aria-current={here ? 'true' : undefined} onClick={() => go(place === section ? 'home' : section)}>
            {t.places[section]}
          </button>
        );
      })}
    </nav>
  );
}
