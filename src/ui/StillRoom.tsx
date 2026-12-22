import { useEffect, useState } from 'react';
import { orbitArena, racingArena, sceneSrc } from '../data/archive';
import { compact, lapSrc, photoSrc, planetSrc, REST } from '../data/assets';
import { loadImage } from '../lib/images';
import { PHOTO_ASPECT, PHOTOS } from '../dome/geometry';
import { mod } from '../dome/math';
import type { Frame } from '../dome/types';
import { openAuthor, openGame, useStore, type Body } from '../state/store';
import { COLUMNS, LapPhoto, LINES } from './LapPhoto';
import { useFrameNumbers } from './room';
import { roomPhotos } from './roomPhoto';

/** A globe fills 94% of its square; the picture of Saturn is 1.15 globes wide on each side. */
const GLOBE_SHARE = 0.94;
const SATURN = { reach: 1.15, aspect: 1280 / 1068 };
/** Thinner rows would be a line of noise. */
const THINNEST = 7;

const rowsOf = ({ rows, frontX, photo }: Frame) => [Math.round(frontX), photo, ...rows.slice(0, racingArena.length).flatMap(({ top, h }) => [Math.round(top), Math.round(h)])];
const planetOf = ({ planet }: Frame) => [planet.x, planet.y, planet.size, planet.alpha].map(Math.round);

/** Closed row: whole lines of the sheet side by side, with the current photo in front. */
function Strip({ run, photo, frontX, h }: { run: string; photo: number; frontX: number; h: number }) {
  const w = h * PHOTO_ASPECT;
  const line = Math.floor(photo / COLUMNS);
  const left = frontX - ((photo % COLUMNS) + 0.5) * w;
  const before = Math.ceil(Math.max(0, left) / (COLUMNS * w));
  const after = Math.ceil(Math.max(0, window.innerWidth - left) / (COLUMNS * w));
  return (
    <div className="still__strip" style={{ left: left - before * COLUMNS * w, width: (before + after) * COLUMNS * w, '--photo': `${w}px` }}>
      {Array.from({ length: before + after }, (_, i) => (
        <span key={i}>
          <img src={lapSrc(run)} alt="" style={{ transform: `translateY(${(-100 * ((((line - before + i) % LINES) + LINES) % LINES)) / LINES}%)` }} />
        </span>
      ))}
    </div>
  );
}

/** The front photo again, large, once the lap rests on it. */
function LargePhoto({ run, photo }: { run: string; photo: number }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    const timer = window.setTimeout(async () => {
      const image = await loadImage(photoSrc(run, photo));
      if (current && image) setSrc(image.src);
    }, REST);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [run, photo]);
  return src && <img src={src} alt="" />;
}

function StillRows() {
  const numbers = useFrameNumbers(rowsOf);
  const place = useStore(state => state.place);
  const scene = useStore(state => state.scene);
  const game = useStore(state => state.game);
  const other = useStore(state => state.other);
  // There the 3D room keeps a dim strip at the foot of the wall: flat, it would cross the planet and the text.
  if (!numbers || place === 'author' || place === 'prompts') return null;
  const open = place === 'race';
  const [frontX, photo, ...boxes] = numbers;
  // Comparing, the photos beside the front one show the stretch, as in the 3D room.
  const beside = other === null ? [] : [-1, 1];
  return racingArena.map((run, i) => {
    const [top, h] = [boxes[i * 2], boxes[i * 2 + 1]];
    if (h < THINNEST) return null;
    const front = open && (i === game || i === other);
    const w = h * PHOTO_ASPECT;
    const fixed = scene !== null && run.scenes?.some(({ n }) => n === scene);
    return (
      <div key={run.id} className={`still__row ${open && !front ? 'is-dim' : ''}`} style={{ top, height: h }} onClick={() => openGame(i)}>
        {!front && <Strip run={run.id} photo={photo} frontX={frontX} h={h} />}
        {front && (
          <div className="still__front" style={{ left: frontX - w / 2, width: w }}>
            {!fixed &&
              beside.map(step => (
                <div key={step} className="still__beside" style={{ translate: `${step * 100}%` }}>
                  <LapPhoto run={run.id} photo={mod(photo + step, PHOTOS)} />
                </div>
              ))}
            {fixed ? (
              <img key={scene} src={sceneSrc(run.id, scene, compact ? 640 : 1600)} alt="" />
            ) : (
              <>
                <LapPhoto run={run.id} photo={photo} />
                <LargePhoto key={photo} run={run.id} photo={photo} />
              </>
            )}
          </div>
        )}
      </div>
    );
  });
}

function StillPlanet() {
  const numbers = useFrameNumbers(planetOf);
  const author = useStore(state => state.author);
  const opened = useStore(state => state.place === 'author');
  const body = useStore(state => (state.place === 'author' ? state.body : 'earth'));
  const other = useStore(state => (state.place === 'author' ? state.other : null));
  if (!numbers) return null;
  const [x, y, size, alpha] = numbers;
  if (!alpha) return null;
  const { width, height } = pictureSize(body, size);
  const picture = (index: number) => <img key={`${index} ${body}`} src={planetSrc(orbitArena[index].id, body)} alt="" />;
  return (
    <div className={`still__planet ${other !== null ? 'is-split' : ''}`} style={{ left: x - width / 2, top: y - height / 2, width, height }} onClick={() => !opened && openAuthor(author)}>
      {picture(author)}
      {other !== null && picture(other)}
    </div>
  );
}

function pictureSize(body: Body, size: number) {
  if (body !== 'saturn') return { width: size / GLOBE_SHARE, height: size / GLOBE_SHARE };
  const width = size * SATURN.reach;
  return { width, height: width / SATURN.aspect };
}

const isTall = () => [Number(window.innerWidth < window.innerHeight)];
/** `front`: only the maquette, cut out to cover the projections behind it. */
function RoomPhoto({ front = false }: { front?: boolean }) {
  const { src, width, height, rings, globe } = (useFrameNumbers(isTall) ?? isTall())[0] ? roomPhotos.tall : roomPhotos.wide;
  return (
    <svg className="still__photo" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid slice">
      {front && (
        <clipPath id="maquette">
          <path d={rings} clipRule="evenodd" />
          <path d={globe} />
        </clipPath>
      )}
      <image href={src} width={width} height={height} clipPath={front ? 'url(#maquette)' : undefined} />
    </svg>
  );
}

/** The room without 3D: its photo, with the same rows and planet, in the same places, as pictures.
 *  Everything it answers to by click is also a button of the page. */
export function StillRoom() {
  const place = useStore(state => state.place);
  return (
    <div className="still" data-place={place} aria-hidden="true">
      <RoomPhoto />
      <div key={place} className="still__projection">
        <StillRows />
        <StillPlanet />
      </div>
      <RoomPhoto front />
    </div>
  );
}
