import { useRef, useState } from 'react';
import { clamp, mix, mod } from '../../lib/math';
import { PHOTOS } from '../../lib/lap';
import { layOn, useFrame } from '../lay';
import { photos, printOf, SLOTS } from './photos';
import { slotAt } from './report';
import { getRoom } from './roomState';

/** px a print is laid out with, before it takes the shape that it has on the ledge. */
const SIZE = { w: 320, h: 187 };

/** How much of the lamp each print loses, from one photo before the front one to four after it: the stands turn away. */
const DIM = [0, 0.03, 0.09, 0.11, 0.12, 0.12];
function dimAt(away: number): string {
  const at = clamp(away + 1, 0, DIM.length - 1);
  return mix(DIM[Math.floor(at)], DIM[Math.ceil(at)], at % 1).toFixed(3);
}

/** The elected row of the stands: a print for each photo in front, on the ledge that the photo of the studio left empty
 *  for them. They go around with the lap. */
export function Row({ photo, game }: { photo: string; game: number }) {
  const [middle, setMiddle] = useState(() => Math.round(getRoom().lap));
  const prints = useRef(new Map<number, HTMLDivElement>());
  const { slots } = photos[photo];
  useFrame(() => {
    const { photo: now, lap, laid } = getRoom();
    if (now !== photo || !slots) return;
    setMiddle(Math.round(lap));
    prints.current.forEach((print, n) => {
      const away = n - lap;
      const there = Math.abs(away) <= SLOTS;
      print.hidden = !there;
      if (!there) return;
      const corners = slotAt(slots, away).map((at, i) => (i % 2 ? laid.y : laid.x) + laid.k * at);
      layOn(print, { x: 0, y: 0, w: 0, h: 0, turn: 0, there: 1, corners }, SIZE.w, SIZE.h);
      print.style.zIndex = String(50 - Math.round(Math.abs(away) * 10));
      print.style.setProperty('--dim', dimAt(away));
    });
  });
  if (!slots) return null;
  const numbers = Array.from({ length: 2 * SLOTS + 1 }, (_, i) => middle - SLOTS + i);
  return (
    <>
      {numbers.map(n => (
        <div
          key={n}
          ref={element => {
            if (element) prints.current.set(n, element);
            else prints.current.delete(n);
          }}
          className="still__print"
        >
          <img src={printOf(game, mod(n, PHOTOS))} alt="" draggable={false} />
        </div>
      ))}
    </>
  );
}
