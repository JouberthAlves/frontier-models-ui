import { useEffect, useRef, type PointerEvent, type RefObject } from 'react';
import { racingArena } from '../data/archive';
import { arenaTracks } from '../data/tracks';
import { createTrack, type TrackDrawing } from '../dome/track';
import { useI18n } from '../i18n/i18n';
import { electGame, getState, openGame, useStore } from '../state/store';
import { trackSize } from './heading';
import { room } from './room';
import { showTip } from './Tip';

const pick = (game: number) => (getState().place === 'race' ? openGame(game) : electGame(game));

/** The real circuits, projected in racing and in an open game. */
export function Circuits() {
  const { t } = useI18n();
  const game = useStore(state => state.game);
  const other = useStore(state => (state.place === 'race' ? state.other : null));
  const inScene = useStore(state => state.place === 'race' && state.scene !== null);
  const box = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const drawing = useRef<TrackDrawing>(null);
  const pointed = useRef<number | null>(null);

  useEffect(() => {
    const place = box.current;
    if (!place) return;
    const track = createTrack({
      game: getState().game,
      onPick: pick,
      onPoint(index) {
        pointed.current = index;
        room.dome?.point(index === null ? null : { kind: 'ring', index });
        if (index === null && tip.current) tip.current.hidden = true;
      }
    });
    drawing.current = track;
    place.append(track.element);
    const leave = room.follow(({ track: { x, y, w, alpha }, lap }) => {
      place.hidden = alpha < 0.02;
      if (place.hidden) return;
      place.style.opacity = String(alpha);
      place.style.width = `${w}px`;
      place.style.transform = `translate(${x}px, ${y}px)`;
      track.setLap(lap);
    });
    return () => {
      leave();
      track.dispose();
    };
  }, []);

  useEffect(() => {
    drawing.current?.choose(game);
    drawing.current?.compare(other);
    drawing.current?.element.setAttribute('aria-label', t.racing.tracks(racingArena.length, arenaTracks[game].name, racingArena[game].model));
  }, [game, other, t]);

  useEffect(() => drawing.current?.showLap(!inScene), [inScene]);

  const follow = ({ clientX: x, clientY: y }: PointerEvent) => {
    if (tip.current && pointed.current !== null) showTip(tip.current, racingArena[pointed.current].model, { x, y, touch: false });
  };
  return (
    <>
      <div ref={box} className="circuits" onPointerMove={follow} hidden />
      <div ref={tip} className="tip" aria-hidden="true" hidden />
    </>
  );
}

/** Beside the drawing: the circuit of the elected game. */
export function TrackData({ blockRef }: { blockRef: RefObject<HTMLElement | null> }) {
  const i18n = useI18n();
  const game = useStore(state => state.game);
  return (
    <section ref={blockRef} className="track-data appear">
      <b>{arenaTracks[game].name}</b>
      <span>{trackSize(i18n, game)}</span>
      <span>{i18n.t.racing.invented}</span>
    </section>
  );
}
