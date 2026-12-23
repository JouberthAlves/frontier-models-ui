import { orbitArena } from '../../data/archive';
import { useI18n } from '../../i18n/i18n';
import { formatRoute } from '../../state/routes';
import { getState, setAuthor, useStore } from '../../state/store';
import '../../styles/places/orbitarium.css';
import { ExternalLink } from '../controls/ExternalLink';
import { GlobeHandle } from '../Handles';
import { Names } from '../orbitarium/Names';
import type { PlaceProps } from './props';

/** The globe, close, and the names of its wedges: the tag is behind the one in front. */
export function Orbitarium({ titleRef, columnRef }: PlaceProps) {
  const { t } = useI18n();
  const author = useStore(state => state.author);
  const { liveUrl } = orbitArena[author];
  return (
    <>
      <section ref={columnRef} className="column orbitarium arrives">
        <h1 ref={titleRef} className="orbitarium__title" tabIndex={-1}>
          {t.orbitarium.title}
        </h1>
        <Names label={t.orbitarium.authors} items={orbitArena.map(({ model }, id) => ({ id, name: model }))} chosen={author} choose={setAuthor} />
        <div className="actions">
          {liveUrl && (
            <ExternalLink className="button is-strong" href={liveUrl}>
              {t.actions.open}
            </ExternalLink>
          )}
          <a className="button" href={formatRoute({ ...getState(), place: 'author', author })}>
            {t.orbitarium.earth}
          </a>
        </div>
      </section>
      <GlobeHandle />
    </>
  );
}
