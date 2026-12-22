import { useEffect, useRef } from 'react';
import { racingArena } from '../data/archive';
import { useI18n } from '../i18n/i18n';
import { electGame, openGame, useStore } from '../state/store';
import { room, standsFor } from './room';

/** Label under this height would cover the row. */
const FITS = 16;

/** Names of the games over their rows, plus the room for the next one. */
export function Rows() {
  const { t } = useI18n();
  const place = useStore(state => state.place);
  const game = useStore(state => state.game);
  const other = useStore(state => state.other);
  const box = useRef<HTMLDivElement>(null);

  useEffect(
    () =>
      room.follow(({ rows }) => {
        rows.forEach(({ x, y, h }, i) => {
          const label = box.current?.children[i] as HTMLElement | undefined;
          if (!label) return;
          label.style.visibility = h < FITS ? 'hidden' : '';
          label.style.transform = `translate(${x}px, ${y.toFixed(1)}px) translateY(-50%)`;
        });
      }),
    []
  );

  return (
    <div ref={box} className="rows appear">
      {racingArena.map((run, i) => {
        const { onPointerEnter, onFocus, ...leave } = standsFor({ kind: 'row', index: i });
        const open = place === 'race' && (i === game || i === other);
        const elect = () => {
          if (place === 'racing') electGame(i);
        };
        return (
          <button
            key={run.id}
            type="button"
            aria-pressed={place === 'home' ? undefined : open || (place === 'racing' && i === game)}
            onClick={() => openGame(i)}
            onPointerEnter={event => {
              onPointerEnter(event);
              if (event.pointerType === 'mouse') elect();
            }}
            onFocus={event => {
              onFocus(event);
              if (event.currentTarget.matches(':focus-visible')) elect();
            }}
            {...leave}
          >
            {run.model}
          </button>
        );
      })}
      <span>{t.racing.next}</span>
    </div>
  );
}
