import type { RefObject } from 'react';
import { racingArena } from '../data/archive';
import { arenaTracks } from '../data/tracks';
import { useI18n } from '../i18n/i18n';
import { mod } from '../lib/math';
import { electGame, useStore } from '../state/store';
import { ExternalLink } from './controls/ExternalLink';
import { Icon } from './controls/Icon';
import { trackSize } from './heading';
import { Track } from './Track';

interface RacingProps {
  titleRef: RefObject<HTMLHeadingElement | null>;
  columnRef: RefObject<HTMLElement | null>;
}

export function Racing({ titleRef, columnRef }: RacingProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const game = useStore(state => state.game);
  const { model, liveUrl } = racingArena[game];
  const step = (by: number) => electGame(mod(game + by, racingArena.length));
  return (
    <section ref={columnRef} className="column racing arrives">
      <h1 ref={titleRef} className="racing__title" tabIndex={-1}>
        {t.racing.invented}
      </h1>
      <Track />
      <div className="racing__game">
        <div aria-live="polite">
          <h2>{model}</h2>
          <p>{arenaTracks[game].name}</p>
          <p>{trackSize(i18n, game)}</p>
        </div>
        <div className="actions">
          {liveUrl && <ExternalLink className="button is-strong" href={liveUrl}>{t.race.play}</ExternalLink>}
          <button type="button" className="button is-square" aria-label={t.racing.previous} onClick={() => step(-1)}>
            <Icon name="back" />
          </button>
          <button type="button" className="button is-square" aria-label={t.racing.following} onClick={() => step(1)}>
            <Icon name="forward" />
          </button>
        </div>
      </div>
    </section>
  );
}
