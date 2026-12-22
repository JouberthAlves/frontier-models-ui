import type { RefObject } from 'react';
import { orbitArena } from '../data/archive';
import { planetSrc } from '../data/assets';
import { useI18n } from '../i18n/i18n';
import { openAuthor, setAuthor, useStore } from '../state/store';
import { Icon } from './controls/Icon';
import { standsFor } from './room';

/** Start: whose Earth is on the dome. */
export function AuthorLabel({ blockRef }: { blockRef: RefObject<HTMLElement | null> }) {
  const { t } = useI18n();
  const author = useStore(state => state.author);
  return (
    <section ref={blockRef} className="author-label appear">
      <button type="button" onClick={() => openAuthor(author)} {...standsFor({ kind: 'planet' })}>
        <b>{orbitArena[author].model}</b>
        <span>{t.home.seeEarth}</span>
      </button>
    </section>
  );
}

/** Orbitarium: the first click brings an author to the dome, the second opens it. */
export function AuthorList({ blockRef }: { blockRef: RefObject<HTMLElement | null> }) {
  const { t } = useI18n();
  const author = useStore(state => state.author);
  return (
    <section ref={blockRef} className="authors appear" role="group" aria-label={t.orbitarium.authors}>
      {orbitArena.map((run, i) => (
        <button key={run.id} type="button" aria-pressed={i === author} onClick={() => (i === author ? openAuthor(i) : setAuthor(i))} {...standsFor({ kind: 'wedge', index: i })}>
          <span className="authors__planet">
            <img src={planetSrc(run.id, 'earth')} alt="" />
          </span>
          {run.model}
          {i === author && (
            <>
              <span className="hidden">, {t.actions.open}</span>
              <Icon name="forward" />
            </>
          )}
        </button>
      ))}
      <span className="authors__slot">{t.orbitarium.next}</span>
    </section>
  );
}
