import { useEffect, useRef, type PointerEvent } from 'react';
import { racingArena } from '../data/archive';
import { arenaTracks } from '../data/tracks';
import { useI18n } from '../i18n/i18n';
import { electGame, getState, useStore } from '../state/store';
import { stage } from './stage';
import { createTrack, type TrackDrawing } from './track/drawing';

/** The real circuits, with the one of the elected game cut out of a photo of it. */
export function Track() {
  const { t } = useI18n();
  const game = useStore(state => state.game);
  const box = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const drawing = useRef<TrackDrawing>(null);

  useEffect(() => {
    if (!box.current) return;
    const track = createTrack({
      game: getState().game,
      box: box.current,
      onPick: electGame,
      onPoint(index) {
        stage.studio?.point(index === null ? null : { kind: 'ring', index });
        if (!tip.current) return;
        tip.current.hidden = index === null;
        if (index !== null) tip.current.textContent = racingArena[index].model;
      }
    });
    drawing.current = track;
    box.current.prepend(...track.sheets);
    const leave = stage.follow(({ lap, light }) => {
      track.setLap(lap);
      track.setShadow(light.shadow);
    });
    return () => {
      leave();
      track.dispose();
    };
  }, []);

  useEffect(() => drawing.current?.choose(game), [game]);

  const follow = ({ clientX, clientY, currentTarget }: PointerEvent<HTMLElement>) => {
    const { left, top } = currentTarget.getBoundingClientRect();
    if (tip.current) tip.current.style.transform = `translate(${clientX - left}px, ${clientY - top}px) translate(-50%, -150%)`;
  };
  return (
    <div ref={box} className="track" role="img" aria-label={t.racing.tracks(racingArena.length, arenaTracks[game].name, racingArena[game].model)} onPointerMove={follow}>
      <span ref={tip} className="tag track__tip" hidden />
    </div>
  );
}
