import { useEffect, useRef } from 'react';
import { insist } from '../../lib/images';
import { clamp01, mix, smooth } from '../../lib/math';
import { prefersReducedMotion } from '../../lib/motion';
import { useStore, type Body } from '../../state/store';
import type { Frame } from '../../studio/types';
import { useFrame } from '../lay';
import { photos, pieceOf } from './photos';
import { loadFilm, loadPainter, loadSkin } from './planetFiles';
import type { Film, Painter, Skin, Subject } from './planetPaint';
import type { Turn, Vec } from './planetMath';
import { poseIn } from './report';
import { getRoom } from './roomState';

/** Out of sight behind the planet, as an angle from the middle of the picture: where the rib that changes it comes from
 *  and where it goes. Seconds it takes. */
const BEHIND = 1.72;
const CROSSING = 0.75;
/** ms without a turn after which the planet is drawn once more, as fine as the screen. */
const REST = 110;
/** Px of the drawing for each one of the page, once it is at rest: on a common screen the browser makes it smaller, and
 *  every px of the map counts. */
const FINE = 2;
/** ms a drawing may take while it turns: past it there are fewer px, down to this share of them. */
const SLOW = 26;
const COARSE = 0.45;

interface Print {
  /** Body and author, and the second author. */
  key: string;
  rival: number | null;
  author: number;
  body: Body;
  side: Side;
  beside: Side | null;
}
interface Side {
  skin: Skin;
  film: Film | null;
}

/** An open planet, drawn by the processor on the stand of the photo, with the light of the studio. */
export function Planet({ photo }: { photo: string }) {
  const author = useStore(state => state.author);
  const other = useStore(state => state.other);
  const body = useStore(state => state.body);
  const canvas = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const cup = useRef<HTMLImageElement>(null);
  const desk = useRef<Desk | null>(null);

  useEffect(() => {
    if (!canvas.current || !front.current) return;
    const made = createDesk([canvas.current, front.current]);
    desk.current = made;
    return () => {
      made.dispose();
      desk.current = null;
    };
  }, []);

  const saturn = photo.startsWith('saturn');
  useEffect(() => {
    // The other photo is on its way: this one keeps the planet it has.
    if ((body === 'saturn') !== saturn) return;
    let gone = false;
    const side = async (who: number): Promise<Side> => {
      const [skin, film] = await Promise.all([loadSkin(who, body), saturn ? loadFilm(who) : null]);
      if (!skin || (saturn && !film)) throw new Error(`${body} ${who}`);
      return { skin, film };
    };
    // For as long as the connection takes to come back.
    void insist(async () => {
      if (gone) return;
      const [painter, left, right] = await Promise.all([loadPainter(), side(author), other === null ? null : side(other)]);
      if (!painter) throw new Error('light');
      if (!gone) desk.current?.lay(painter, { key: `${body} ${author}`, rival: other, author, body, side: left, beside: right });
    });
    return () => {
      gone = true;
    };
  }, [author, other, body, saturn]);

  useFrame(frame => {
    const { photo: now, laid } = getRoom();
    if (now !== photo) return;
    desk.current?.write(frame, photo);
    const { cup: piece } = photos[photo];
    if (!cup.current || !piece) return;
    const [x, y, w, h] = piece;
    const { style } = cup.current;
    style.width = `${w * laid.k}px`;
    style.height = `${h * laid.k}px`;
    style.transform = `translate(${laid.x + x * laid.k}px, ${laid.y + y * laid.k}px)`;
  });
  return (
    <>
      <canvas ref={canvas} className="still__planet" />
      <img ref={cup} className="still__cup" src={pieceOf(`${photo}-cup`)} alt="" draggable={false} />
      <canvas ref={front} className="still__planet" />
    </>
  );
}

interface Desk {
  lay(painter: Painter, print: Print): void;
  write(frame: Frame, photo: string): void;
  dispose(): void;
}

/** The two canvases hold the planet and what of its rings goes over the stand. */
function createDesk(canvases: HTMLCanvasElement[]): Desk {
  const [context, front] = canvases.map(canvas => canvas.getContext('2d'));
  let painter: Painter | null = null;
  let now: Print | null = null;
  /** The one that the rib is wiping, as it stood when the next one came. */
  let was: { print: Print; pose: Turn } | null = null;
  let pose: Turn | null = null;
  /** Way of the rib that changes the planet, and of the one that brings the half of a second author. 0 to 1. */
  let changed = 1;
  let divided = 0;
  let halves = 0;
  let quality = 1;
  let request = 0;
  let timer = 0;
  let before = 0;
  let paint: ((fine: boolean) => void) | null = null;
  let shown = '';

  function tick(at: number) {
    request = 0;
    const dt = before ? Math.min(0.05, (at - before) / 1000) : 1 / 60;
    before = at;
    if (changed < 1) changed = clamp01(changed + dt / CROSSING);
    else if (divided !== halves) divided = halves ? Math.min(1, divided + (2 * dt) / CROSSING) : Math.max(0, divided - (2 * dt) / CROSSING);
    if (changed === 1) was = null;
    if (now && !divided && !halves) now.beside = null;
    draw(false);
    if (changed < 1 || divided !== halves) request = requestAnimationFrame(tick);
    else before = 0;
  }
  function draw(fine: boolean) {
    if (!paint) return;
    const start = performance.now();
    paint(fine);
    const took = performance.now() - start;
    window.clearTimeout(timer);
    if (fine) return;
    if (took > SLOW) quality = Math.max(COARSE, quality * Math.max(0.6, Math.sqrt((SLOW * 0.8) / took)));
    else if (took < SLOW / 2) quality = Math.min(1, quality * 1.08);
    timer = window.setTimeout(() => draw(true), REST);
  }

  return {
    lay(next, print) {
      painter = next;
      const same = now?.key === print.key;
      if (same && now?.rival === print.rival) return;
      halves = print.beside ? 1 : 0;
      if (same && now) {
        // The second author leaves the way it came: its half is still there meanwhile.
        now.rival = print.rival;
        now.beside = print.beside ?? now.beside;
      } else {
        was = now && pose && { print: now, pose };
        now = print;
        changed = was ? 0 : 1;
        divided = halves;
      }
      if (prefersReducedMotion()) [changed, divided] = [1, halves];
      shown = '';
      if (!request) request = requestAnimationFrame(tick);
    },
    write({ globe: { x, y, r } }, photo) {
      const { turn, tilt } = getRoom();
      const { eye } = photos[photo];
      const reach = now?.side.film?.outer ?? 1;
      const half = Math.ceil(r * (reach * 1.04 + 0.02));
      const [left, top] = [Math.floor(x) - half, Math.floor(y) - half];
      // Drawn again a moment later, when the frame may already say another place.
      paint = fine => {
        if (!painter || !now || !context || !front) return;
        const screen = Math.min(2, window.devicePixelRatio || 1);
        const density = fine ? Math.max(FINE, screen) : screen * quality;
        const size = Math.round(2 * half * density);
        for (const canvas of now.side.film ? canvases : canvases.slice(0, 1)) if (canvas.width !== size) canvas.width = canvas.height = size;
        const scale = size / (2 * half);
        const unit = (r * Math.sqrt(eye[2] ** 2 - 1)) / eye[2];
        const seat = { width: size, height: size, x: (x - left) * scale, y: (y - top) * scale, scale: unit * scale, eye: eye as Vec };
        const mine = poseIn(now, turn, tilt);
        pose = mine;
        const { skin, film } = now.side;
        const subject: Subject = { turn: mine, flat: skin.flat, skin, film, other: null, cut: 0 };
        if (was && changed < 1) {
          // One turns into the other as the rib goes over it.
          const share = smooth(changed);
          Object.assign(subject, { flat: mix(was.print.side.skin.flat, skin.flat, share), other: { ...was.print.side, turn: was.pose }, cut: mix(-BEHIND, BEHIND, share) });
        } else if (now.beside) {
          const share = smooth(divided);
          Object.assign(subject, { flat: mix(skin.flat, (skin.flat + now.beside.skin.flat) / 2, share), other: { ...now.beside, turn: mine }, cut: mix(BEHIND, 0, share) });
        }
        painter(context, front, seat, subject);
      };
      for (const { style } of canvases) {
        style.width = style.height = `${2 * half}px`;
        style.transform = `translate(${left}px, ${top}px)`;
      }
      const next = [now?.key, now?.rival, half, left, top, turn.toFixed(4), tilt.toFixed(4)].join();
      if (next === shown || !now) return;
      // The first drawing of a planet that stands still is the fine one.
      const first = shown === '';
      shown = next;
      if (!request) draw(first && !getRoom().moving);
    },
    dispose() {
      cancelAnimationFrame(request);
      window.clearTimeout(timer);
    }
  };
}
