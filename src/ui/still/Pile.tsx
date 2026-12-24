import { useEffect, useRef } from 'react';
import { racingArena, sceneSrc } from '../../data/archive';
import { photoSrc, REST } from '../../data/assets';
import { isGenerous } from '../../lib/connection';
import { loadImage } from '../../lib/images';
import { PHOTOS } from '../../lib/lap';
import { mod } from '../../lib/math';
import { useStore } from '../../state/store';
import { useFrame } from '../lay';
import { createPile, type Picture } from './deck';
import { printOf } from './photos';
import { getRoom } from './roomState';

/** The large prints of an open game, one on top of the other. `index`: 1 for the game it is compared with. */
export function Pile({ photo, index, game }: { photo: string; index: number; game: number }) {
  const scene = useStore(state => state.scene);
  const root = useRef<HTMLDivElement>(null);
  const pile = useRef<ReturnType<typeof createPile>>(null);
  const last = useRef<{ stop: number; scene: number | null } | null>(null);
  const rest = useRef(0);

  useEffect(() => {
    if (!root.current) return;
    pile.current = createPile(root.current);
    return () => {
      window.clearTimeout(rest.current);
      pile.current?.dispose();
      pile.current = null;
    };
  }, []);

  useFrame(() => {
    const { photo: now, stop, pull, held, page } = getRoom();
    const hold = held[index];
    if (now !== photo || !pile.current || !hold) return;
    const { id } = racingArena[game];
    const lap = (away: number): Picture => {
      const at = mod(stop + away, PHOTOS);
      return { key: `${game} ${at}`, small: printOf(game, at), large: photoSrc(id, at) };
    };
    const fixed = scene !== null && { key: `${game} s${scene}`, small: sceneSrc(id, scene, 640), large: sceneSrc(id, scene, 1920) };
    const before = last.current ?? { stop, scene };
    const forward = before.scene === scene ? scene !== null || mod(stop - before.stop, PHOTOS) < PHOTOS / 2 : scene !== null;
    // Pulled to either side, a fixed scene makes room for the photo the lap was on.
    pile.current.write({ ...hold, page, pull, shown: fixed || lap(0), after: lap(fixed ? 0 : 1), before: lap(fixed ? 0 : -1), forward });
    if (last.current && before.stop === stop && before.scene === scene) return;
    last.current = { stop, scene };
    window.clearTimeout(rest.current);
    // Once the hand rests, the files of the photos to each side.
    if (!fixed && isGenerous()) rest.current = window.setTimeout(() => [1, -1].forEach(by => void loadImage(lap(by).large)), REST * 4);
  });
  return <div ref={root} className="still__pile" />;
}
