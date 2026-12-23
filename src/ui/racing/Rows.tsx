import { useRef } from 'react';
import { racingArena } from '../../data/archive';
import { useI18n } from '../../i18n/i18n';
import { electGame, useStore } from '../../state/store';
import { useFrame } from '../lay';
import { stage } from '../stage';

/** On photos lower than this, in px, a name would hide them: there only the elected row has one. */
const LOW = 32;

/** The name of each game, on the edge of the ledge where its row starts. */
export function Rows() {
  const { t } = useI18n();
  const game = useStore(state => state.game);
  const names = useRef<(HTMLButtonElement | null)[]>([]);
  useFrame(({ rows }) => {
    rows.forEach(({ x, y, turn, h, there }, i) => {
      const name = names.current[i];
      if (!name) return;
      name.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${turn.toFixed(4)}rad)`;
      name.style.opacity = there > 0.99 ? '' : String(Math.max(0, there * 3 - 2));
      name.hidden = there < 0.67 || (i !== game && h < LOW);
    });
  });
  return (
    <div className="ledges arrives" role="group" aria-label={t.racing.games}>
      {racingArena.map(({ id, model }, i) => (
        <button
          key={id}
          ref={element => {
            names.current[i] = element;
          }}
          type="button"
          className="ledge"
          aria-pressed={i === game}
          onClick={() => electGame(i)}
          onFocus={event => event.currentTarget.matches(':focus-visible') && stage.studio?.point({ kind: 'ring', index: i })}
          onBlur={() => stage.studio?.point(null)}
        >
          <span>{model}</span>
        </button>
      ))}
    </div>
  );
}
