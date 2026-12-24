import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { insist, loadImage, recover } from '../../lib/images';
import { getState, useStore, type Place } from '../../state/store';
import '../../styles/still.css';
import { useFrame } from '../lay';
import { Globe } from './Globe';
import { Papers } from './Papers';
import { fileOf, photos, pieceOf } from './photos';
import { Pile } from './Pile';
import { Planet } from './Planet';
import { readyPlanet } from './planetFiles';
import { getRoom, setFloor, usePhoto } from './roomState';
import { Row } from './Row';
import { Shade } from './Shade';

/** ms that a photo may be on its way with the one before it still there. After that the old one goes, for the words of the
 *  page are already the ones of the new place. */
const SOON = 150;
/** ms after which the place comes without its photo, on a bare table: the photo follows. Papers are all there without it. */
const PATIENCE: Partial<Record<Place, number>> = { prompts: 400, archive: 400 };
const LONGEST = 6000;
/** px of a photo that go on to the edge of a window where it does not reach. */
const RIM = 24;

interface Shot {
  key: string;
  file: string;
  place: Place;
  game: number;
  /** Its file is not here yet. */
  late: boolean;
}

/** The studio without a GPU: a photo of the place, and on it what the hand may move, laid where the photo has it. */
export default function Room() {
  const floor = useRef<HTMLDivElement>(null);
  const photo = usePhoto();
  const [shots, setShots] = useState<Shot[]>([]);

  useLayoutEffect(() => {
    setFloor(floor.current);
    return () => setFloor(null);
  }, []);

  // The papers of the page and the pieces laid on a photo are pictures too: they come back with the connection.
  useEffect(() => {
    const failed = ({ target }: Event) => target instanceof HTMLImageElement && recover(target);
    window.addEventListener('error', failed, true);
    return () => window.removeEventListener('error', failed, true);
  }, []);

  // The next photo comes up over the one before it, once it is all there.
  useEffect(() => {
    if (!photos[photo]) return;
    const { place, game, author, other, body } = getState();
    const shot = { key: photo, file: fileOf(photo, getRoom().laid.k), place, game };
    const { classList } = document.body;
    let gone = false;
    // For as long as the connection takes to come back.
    const ready = insist(async () => {
      if (gone) return;
      const [image] = await Promise.all([loadImage(shot.file), place === 'author' && readyPlanet({ author, other, body })]);
      if (!image) throw new Error(shot.file);
    });
    const show = (late: boolean) => {
      if (gone) return;
      const alone = classList.contains('is-coming');
      classList.remove('is-coming');
      setShots(before => {
        const last = before[before.length - 1];
        if (last?.key === photo) return last.late === late ? before : [...before.slice(0, -1), { ...last, late }];
        return [...(alone ? [] : before.slice(-1)), { ...shot, late }];
      });
    };
    const soon = window.setTimeout(() => classList.add('is-coming'), SOON);
    const patience = window.setTimeout(() => show(true), PATIENCE[place] ?? LONGEST);
    void ready.then(() => {
      window.clearTimeout(soon);
      window.clearTimeout(patience);
      show(false);
    });
    return () => {
      gone = true;
      window.clearTimeout(soon);
      window.clearTimeout(patience);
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

function Print({ shot: { key, file, place, game, late }, current, onCover }: { shot: Shot; current: boolean; onCover: () => void }) {
  const picture = useRef<HTMLImageElement>(null);
  const rim = useRef<HTMLDivElement>(null);
  const other = useStore(state => state.other);
  const { w, h } = photos[key];
  useFrame(() => {
    const { photo, laid: { k, x, y }, page } = getRoom();
    // One that leaves stays where it was.
    if (!picture.current || !rim.current || photo !== key) return;
    const { style } = picture.current;
    style.width = `${w * k}px`;
    style.height = `${h * k}px`;
    style.transform = `translate(${x}px, ${y}px)`;
    // Where the photo ends inside the window its last px go on to the edge: there it is nothing but table.
    const past = [y, page.width - x - w * k, page.height - y - h * k, x].map(px => Math.max(0, px));
    rim.current.hidden = !past.some(Boolean);
    if (rim.current.hidden) return;
    const [top, right, bottom, left] = past;
    Object.assign(rim.current.style, {
      width: `${w * k + left + right}px`,
      height: `${h * k + top + bottom}px`,
      transform: `translate(${x - left}px, ${y - top}px)`,
      // One px more, under the photo: its edge falls between two px, and what is behind both would show there as a line.
      borderWidth: past.map(px => `${px && px + 1}px`).join(' ')
    });
  });
  return (
    <div className="still__shot" onAnimationEnd={event => event.target === event.currentTarget && current && onCover()}>
      {!late && (
        <>
          <div ref={rim} className="still__rim" style={{ borderImage: `url(${file}) ${RIM} stretch` }} hidden />
          <img ref={picture} className="still__photo" src={file} alt="" draggable={false} />
        </>
      )}
      {/* The film: without it the wide even orange shows the squares that the file of a photo was cut in. */}
      <div className="still__grain" style={{ backgroundImage: `url(${pieceOf('grain')})` }} />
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
