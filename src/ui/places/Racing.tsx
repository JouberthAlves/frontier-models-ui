import { racingArena } from '../../data/archive';
import { arenaTracks } from '../../data/tracks';
import { useI18n } from '../../i18n/i18n';
import { mod } from '../../lib/math';
import { formatRoute } from '../../state/routes';
import { electGame, getState, useStore } from '../../state/store';
import '../../styles/places/racing.css';
import { ExternalLink } from '../controls/ExternalLink';
import { Icon } from '../controls/Icon';
import { RingsHandle } from '../Handles';
import { trackSize } from '../heading';
import { Rows } from '../racing/Rows';
import { Zones } from '../racing/Zones';
import { Track } from '../Track';
import type { PlaceProps } from './props';

/** The stands: one row of photos per game, and the circuit of the elected one. */
export function Racing({ titleRef, columnRef }: PlaceProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const game = useStore(state => state.game);
  const { model, liveUrl } = racingArena[game];
  const step = (by: number) => electGame(mod(game + by, racingArena.length));
  return (
    <>
      <section ref={columnRef} className="column racing arrives">
        <h1 ref={titleRef} className="racing__title" tabIndex={-1}>
          {t.racing.invented}
        </h1>
        <Track />
        <div className="racing__game">
          <div aria-live="polite">
            <h2>{model}</h2>
            <p>{arenaTracks[game].name}</p>
            <p className="racing__size">{trackSize(i18n, game)}</p>
            {liveUrl && <p className="for-keys">{t.race.controls}</p>}
          </div>
          <div className="actions">
            {liveUrl && <ExternalLink className="button is-strong" href={liveUrl}>{t.race.play}</ExternalLink>}
            <a className="button" href={formatRoute({ ...getState(), place: 'race', game })}>
              {t.racing.photos}
            </a>
            {/* Ink on the table, as the ways to the photos of an open game, and always together. */}
            <span className="racing__ways">
              <button type="button" aria-label={t.racing.previous} onClick={() => step(-1)}>
                <Icon name="back" />
              </button>
              <button type="button" aria-label={t.racing.following} onClick={() => step(1)}>
                <Icon name="forward" />
              </button>
            </span>
          </div>
        </div>
        <Zones />
      </section>
      <Rows />
      <RingsHandle />
    </>
  );
}
