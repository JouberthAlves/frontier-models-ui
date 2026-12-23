import { useEffect, useRef, useState } from 'react';
import { orbitArena } from '../../data/archive';
import { REST } from '../../data/assets';
import { isGenerous } from '../../lib/connection';
import { loadImage } from '../../lib/images';
import { mod } from '../../lib/math';
import { useStore } from '../../state/store';
import { useFrame } from '../lay';
import { front, globeOf, photos, pieceOf } from './photos';
import { getRoom } from './roomState';

/** The globe with the wedge of the chosen author in front: a piece of the same photo, laid over it. The photo itself
 *  shows the author of the opening. */
export function Globe({ photo }: { photo: string }) {
  const author = useStore(state => state.author);
  const box = useRef<HTMLDivElement>(null);
  /** The last two: the old one stays under the new one while it comes up. */
  const [seen, setSeen] = useState<number[]>([front]);
  useEffect(() => {
    if (seen[seen.length - 1] === author) return;
    let gone = false;
    void loadImage(pieceOf(globeOf(author, photo))).then(() => {
      if (!gone) setSeen(before => [...before.filter(one => one !== author).slice(-1), author]);
    });
    return () => {
      gone = true;
    };
  }, [author, photo, seen]);
  // Whoever goes through the names, or turns the globe, finds the next one already there.
  useEffect(() => {
    if (!isGenerous()) return;
    const timer = window.setTimeout(() => [1, -1].forEach(by => void loadImage(pieceOf(globeOf(mod(author + by, orbitArena.length), photo)))), REST * 4);
    return () => window.clearTimeout(timer);
  }, [author, photo]);
  useFrame(() => {
    const { photo: now, laid } = getRoom();
    const { piece } = photos[photo];
    if (!box.current || !piece || now !== photo) return;
    const [x, y, w, h] = piece;
    const { style } = box.current;
    style.width = `${w * laid.k}px`;
    style.height = `${h * laid.k}px`;
    style.transform = `translate(${laid.x + x * laid.k}px, ${laid.y + y * laid.k}px)`;
  });
  return (
    <div ref={box} className="still__globe">
      {seen.map(one => (
        // Nothing to lay over the photo while it is the only one.
        <img key={one} src={pieceOf(globeOf(one, photo))} alt="" draggable={false} hidden={seen.length === 1 && one === front} loading="lazy" />
      ))}
    </div>
  );
}
