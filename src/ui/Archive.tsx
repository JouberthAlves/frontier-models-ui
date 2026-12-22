import { useEffect, type RefObject } from 'react';
import { olderRuns, orbitArena, racingArena } from '../data/archive';
import { planetSrc, thumbSrc } from '../data/assets';
import { promptLabel } from '../data/prompts';
import { NARROW } from '../dome/geometry';
import type { Frame, Plate } from '../dome/types';
import { useI18n } from '../i18n/i18n';
import { openAuthor, openGame, pickOlder, useStore } from '../state/store';
import { LapPhoto } from './LapPhoto';
import { room, standsFor, useFrameNumbers, useLive } from './room';

type Piece = Pick<Plate, 'kind' | 'index' | 'round'>;
const pieces = (kind: Piece['kind'], round: boolean, count: number): Piece[] => Array.from({ length: count }, (_, index) => ({ kind, index, round }));

/** Both rows have the same number of places: what is free is the room for the next ones. */
const PLACES = Math.max(orbitArena.length, racingArena.length) + 1;
const AUTHOR_ROW = [...pieces('author', true, orbitArena.length), ...pieces('slot', true, PLACES - orbitArena.length)];
const GAME_ROW = [...pieces('game', false, racingArena.length), ...pieces('slot', false, PLACES - racingArena.length)];
const OLDER_ROW = pieces('older', false, olderRuns.length).map(piece => ({ ...piece, round: olderRuns[piece.index].benchmark === 'orbitarium' }));
const PIECES = [...AUTHOR_ROW, ...GAME_ROW, ...OLDER_ROW];

/** The ends of the rows climb a little with the wall, in share of the window height. */
const CLIMB = 0.055;

/** Tells the 3D room where the HTML left space for each picture. */
function sendPlates(list: HTMLElement) {
  const frame = list.getBoundingClientRect();
  const boxes = [...list.querySelectorAll('.plate')].map(box => box.getBoundingClientRect());
  room.dome?.setArchive({
    top: frame.top,
    bottom: frame.bottom,
    plates: PIECES.map((piece, i) => ({ ...piece, x: boxes[i].left, y: boxes[i].top, w: boxes[i].width, h: boxes[i].height }))
  });
}

function bend(list: HTMLElement) {
  const { clientWidth: width = 0, clientHeight: height = 0 } = list.offsetParent ?? {};
  for (const item of list.querySelectorAll<HTMLElement>('h2, li')) {
    const { left, width: w } = item.getBoundingClientRect();
    const q = ((2 * (left + w / 2)) / width - 1) ** 2;
    item.style.translate = width < NARROW ? '' : `0 ${(-CLIMB * height * q).toFixed(1)}px`;
  }
}

const photoOf = (frame: Frame) => [frame.photo];

/** Picture of a project in the still room. In 3D the dome draws it over the same box. */
function StillPicture({ kind, index }: Piece) {
  const photo = useFrameNumbers(photoOf)?.[0] ?? 0;
  if (kind === 'game') return <LapPhoto run={racingArena[index].id} photo={photo} />;
  if (kind === 'author') return <img src={planetSrc(orbitArena[index].id, 'earth')} alt="" />;
  if (kind === 'older' && olderRuns[index].thumb) return <img src={thumbSrc(olderRuns[index].id)} alt="" />;
  return null;
}

/** Older runs without a picture get a circuit or a planet with its ring. */
const Sign = ({ round }: { round: boolean }) => (
  <svg className="plate__sign" viewBox={round ? '0 0 30 30' : '0 0 48 27'} aria-hidden="true">
    {round ? <path d="M10 15a5 5 0 1 0 10 0a5 5 0 1 0-10 0M10.6 12.6C6 15.6 3.9 18.500 4.800 19.700c1.400 1.900 7.300 0 13.200-4.100s8.600-8.600 7.200-10.400c-.9-1.200-3.700-.8-7.400 1" /> : <path d="M15 19.500c-6 0-6-11 0-11h9c4 0 3.500-3 8-3 9 0 8 14 0 14z" />}
  </svg>
);

export function Archive({ blockRef }: { blockRef: RefObject<HTMLElement | null> }) {
  const { t, lang } = useI18n();
  const older = useStore(state => state.older);
  const live = useLive();

  useEffect(() => {
    const list = blockRef.current;
    if (!list) return;
    const send = () => sendPlates(list);
    const lay = () => {
      bend(list);
      // The buttons of the picked run take room from the list, and may push the run itself out of it.
      list.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
      send();
    };
    const sizes = new ResizeObserver(lay);
    for (const box of [list, ...list.children]) sizes.observe(box);
    list.addEventListener('scroll', send, { passive: true });
    window.addEventListener('resize', lay);
    return () => {
      sizes.disconnect();
      list.removeEventListener('scroll', send);
      window.removeEventListener('resize', lay);
    };
  }, [blockRef, lang]);

  const item = (piece: Piece, position: number) => {
    const { kind, index, round } = piece;
    const picture = <span className={`plate ${round ? 'is-round' : ''}`}>{!live && <StillPicture {...piece} />}
      {kind === 'older' && !olderRuns[index].thumb && <Sign round={round} />}</span>;
    if (kind === 'slot') {
      return (
        <li key={position} className="is-slot">
          {picture}
          <span>{round ? t.orbitarium.next : t.racing.next}</span>
        </li>
      );
    }
    const run = kind === 'older' ? olderRuns[index] : kind === 'game' ? racingArena[index] : orbitArena[index];
    const picked = run.key === older;
    const open = kind === 'older' ? () => pickOlder(picked ? null : run.key) : kind === 'game' ? () => openGame(index) : () => openAuthor(index);
    return (
      <li key={position}>
        <button type="button" aria-pressed={kind === 'older' ? picked : undefined} onClick={open} {...standsFor({ kind: 'plate', index: position })}>
          {picture}
          <span>
            {run.model}
            {kind === 'older' && run.prompt && <small> {promptLabel(run.prompt)}</small>}
          </span>
        </button>
      </li>
    );
  };
  return (
    <section ref={blockRef} className="archive appear">
      <section>
        <h2>{t.places.orbitarium}</h2>
        <ul style={{ '--places': PLACES }}>{AUTHOR_ROW.map((piece, i) => item(piece, i))}</ul>
      </section>
      <section>
        <h2>{t.places.racing}</h2>
        <ul style={{ '--places': PLACES }}>{GAME_ROW.map((piece, i) => item(piece, AUTHOR_ROW.length + i))}</ul>
      </section>
      <section className="is-older">
        <h2>{t.archive.older}</h2>
        <ul>{OLDER_ROW.map((piece, i) => item(piece, AUTHOR_ROW.length + GAME_ROW.length + i))}</ul>
      </section>
    </section>
  );
}
