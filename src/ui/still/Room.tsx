import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { loadImage } from '../../lib/images';
import { getState, useStore, type Place } from '../../state/store';
import '../../styles/still.css';
import { useFrame } from '../lay';
import { Globe } from './Globe';
import { grain } from './grain';
import { Papers } from './Papers';
import { fileOf, photos } from './photos';
import { Pile } from './Pile';
import { Planet } from './Planet';
import { readyPlanet } from './planetFiles';
import { getRoom, setFloor, usePhoto } from './roomState';
import { Row } from './Row';
import { Shade } from './Shade';

/** ms that a photo which is on its way may hold the one before it: past this it comes with what it has. */
const PATIENCE = 6000;

interface Shot {
  key: string;
  file: string;
  place: Place;
  game: number;
}

/** The studio without a GPU: a photo of the place, and on it what the hand may move, laid where the photo has it. */
export default function Room() {
  const floor = useRef<HTMLDivElement>(null);
  const photo = usePhoto();
  const [shots, setShots] = useState<Shot[]>([]);

  useLayoutEffect(() => {
    floor.current?.style.setProperty('--grain', grain());
    setFloor(floor.current);
    return () => setFloor(null);
  }, []);

  // The next photo comes up over the one before it, once it is all there.
  useEffect(() => {
    if (!photos[photo]) return;
    const { place, game, author, other, body } = getState();
    const shot = { key: photo, file: fileOf(photo, getRoom().laid.k), place, game };
    let gone = false;
    const patience = new Promise(resolve => window.setTimeout(resolve, PATIENCE));
    void Promise.race([Promise.all([loadImage(shot.file), place === 'author' && readyPlanet({ author, other, body })]), patience]).then(() => {
      if (!gone) setShots(before => (before[before.length - 1]?.key === photo ? before : [...before.slice(-1), shot]));
    });
    return () => {
      gone = true;
    };
  }, [photo]);

  return (
    <div ref={floor} className="studio still" aria-hidden="true">
      {shots.map((shot, i) => (
        <Print key={shot.key} shot={shot} current={i === shots.length - 1} onCover={() => setShots(all => all.slice(-1))} />
      ))}
    </div>
  );
}

function Print({ shot: { key, file, place, game }, current, onCover }: { shot: Shot; current: boolean; onCover: () => void }) {
  const picture = useRef<HTMLImageElement>(null);
  const other = useStore(state => state.other);
  const { w, h } = photos[key];
  useFrame(() => {
    const { photo, laid } = getRoom();
    // One that leaves stays where it was.
    if (!picture.current || photo !== key) return;
    const { style } = picture.current;
    style.width = `${w * laid.k}px`;
    style.height = `${h * laid.k}px`;
    style.transform = `translate(${laid.x}px, ${laid.y}px)`;
  });
  return (
    <div className="still__shot" onAnimationEnd={event => event.target === event.currentTarget && current && onCover()}>
      <img ref={picture} className="still__photo" src={file} alt="" draggable={false} />
      <div className="still__grain" />
      {place === 'racing' && <Row photo={key} game={game} />}
      {place === 'race' && <Pile photo={key} index={0} game={game} />}
      {place === 'race' && other !== null && <Pile photo={key} index={1} game={other} />}
      {place === 'orbitarium' && <Globe photo={key} />}
      {place === 'author' && <Planet photo={key} />}
      {place === 'prompts' && <Papers />}
      {place === 'archive' && <Shade photo={key} />}
    </div>
  );
}
