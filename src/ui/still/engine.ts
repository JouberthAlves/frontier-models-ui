import { orbitArena, olderRuns, promptKeys } from '../../data/archive';
import { REST } from '../../data/assets';
import { arenaTracks } from '../../data/tracks';
import { fractionAt, photoAt, PHOTOS } from '../../lib/lap';
import { insist, loadImage } from '../../lib/images';
import { clamp, mod, RAD, settle, spring, stepSpring } from '../../lib/math';
import { prefersReducedMotion } from '../../lib/motion';
import type { Place } from '../../state/store';
import { createFrame } from '../../studio/frame';
import type { Grip } from '../../studio/hand';
import { createInput } from '../../studio/input';
import { layTable } from '../../studio/places/table';
import type { Layout, Rect, Studio, StudioOptions, Target, View } from '../../studio/types';
import { clearOf, fileOf, focalOf, frameIn, front, isBeside, lay, photoOf, photos, windowOf } from './photos';
import { inside, pickIn } from './pick';
import { peekOf, writeOlder, writeSheets } from './slabs';
import { spotOf, wayOut, writeModel, writePlanet, writePrints } from './report';
import { getRoom, setHands, setRoom } from './roomState';

const PLACES: Place[] = ['home', 'racing', 'race', 'orbitarium', 'author', 'prompts', 'archive'];
/** Speeds of what the hand moves, the same as in the 3D studio: in the hand, let go, and sent by a key or a button. */
const [HELD, LOOSE, SENT] = [15, 4.2, 5.5];
const TILT = 65 * RAD;
/** px over an open planet for the names of two authors. */
const NAMES = 34;
/** The model on the table, seen from above: for `layTable`. */
const MODEL = { floor: -2.18, reach: 2.825 };
/** How far a print has to be pulled to go, and the push that also does it, in prints per second. */
const [FAR, PUSH] = [0.2, 0.7];
/** Share of the globe that the hand crosses to bring the next author. */
const STEP = 0.8;

/** The studio without a GPU. It keeps the promises of the 3D one, says where everything is on the photos, and never draws:
 *  `Room.tsx` does. */
export function createStill({ view: firstView, layout: firstLayout, onEvent, onFrame }: StudioOptions): Studio {
  let view: View = { ...firstView };
  let layout: Layout = firstLayout;
  const frame = createFrame(PLACES);
  const lap = spring(0, SENT);
  const [turn, tilt, slide] = [spring(0, SENT), spring(0, SENT), spring(0, 7)];
  const behind = promptKeys.map((_, i) => spring(i, 5.5));
  const lifted = olderRuns.map(() => ({ over: spring(0, 11), picked: spring(0, 6) }));
  const springs = [lap, turn, tilt, slide, ...behind, ...lifted.flatMap(({ over, picked }) => [over, picked])];
  let pull: number | null = null;
  let pulled = { at: 0, before: 0, speed: 0 };
  let held = false;
  let request = 0;
  let last = 0;
  let disposed = false;

  const table = () => layTable(layout, windowOf(layout), { focal: focalOf(layout.height), floor: MODEL.floor, reach: MODEL.reach });
  let laidTable: ReturnType<typeof table> | null = null;

  /** Where the subject of a photo goes, asked again only for another window or other words. */
  let answer: { of: unknown[]; to: ReturnType<typeof frameIn> } | null = null;
  function framed(key: string, free: Rect) {
    const of = [key, layout, view.other === null];
    if (answer && of.every((one, i) => one === answer?.of[i])) return answer.to;
    const to = frameIn(view, layout, free);
    answer = { of, to: view.place === 'orbitarium' || view.place === 'author' ? clearOf(photos[key], to, { ...layout, free }) : to };
    return answer.to;
  }

  function place(moving: boolean) {
    laidTable = view.place === 'archive' ? table() : null;
    const key = photoOf(view, layout, Boolean(laidTable?.deal.pitch));
    const photo = photos[key];
    if (!photo) return;
    const free = { ...windowOf(layout) };
    if (view.place === 'author' && view.other !== null) {
      free.y += NAMES;
      free.h -= NAMES;
    } else if (view.place === 'prompts' && !isBeside(layout)) free.h -= peekOf(layout);
    const foot = laidTable?.foot;
    const laid = lay(photo, foot ? { ...foot, x: foot.x - slide.x * (laidTable?.deal.pitch ?? 0) } : framed(key, free), layout);
    const pair = view.other !== null;
    const large = view.place === 'race' ? [0, 1].map(k => ({ spot: spotOf(layout, pair, k), way: wayOut(layout, pair, k) })) : [];
    setRoom({ photo: key, laid, lap: lap.x, stop: mod(Math.round(lap.target), PHOTOS), page: layout, held: large, pull, turn: turn.x, tilt: tilt.x, moving });
    for (const name of PLACES) frame.there[name] = name === view.place || (name === 'racing' && view.place === 'race') || (name === 'orbitarium' && view.place === 'author') ? 1 : 0;
    writeModel(frame, photo, laid, view, lap.x);
    if (view.place === 'race') writePrints(frame, layout, pair);
    if (view.place === 'author') writePlanet(frame, photo, laid, view, turn.x, tilt.x);
    writeSheets(frame, layout, behind, frame.there.prompts);
    if (laidTable) writeOlder(frame, laidTable, lifted, slide.x, 1);
    onFrame(frame);
  }
  function tick(now: number) {
    request = 0;
    if (disposed) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    let moving = held;
    for (const each of springs) moving = stepSpring(each, dt) || moving;
    place(moving);
    if (moving) request = requestAnimationFrame(tick);
    else last = 0;
  }
  function wake() {
    if (disposed) return;
    if (prefersReducedMotion()) springs.forEach(settle);
    if (!request) request = requestAnimationFrame(tick);
  }

  const send = (photos: number) => {
    lap.speed = SENT;
    lap.target = Math.round(lap.target + photos);
    wake();
  };
  const seek = () => view.place === 'race' && onEvent({ type: 'seek', fraction: fractionAt(arenaTracks[view.game].u, mod(Math.round(lap.target), PHOTOS)) });

  /* ---------- the hand ---------- */
  function at(x: number, y: number): Target {
    if (view.place === 'race') {
      const count = view.other === null ? 1 : 2;
      const index = frame.prints.slice(0, count).findIndex(({ corners }) => inside(corners, x, y));
      return index < 0 ? { kind: 'table' } : { kind: 'print', index };
    }
    if (view.place === 'prompts') {
      const under = frame.sheets.map(({ corners }) => inside(corners, x, y));
      const index = under[frame.sheetOnTop] ? frame.sheetOnTop : under.indexOf(true);
      if (index >= 0) return { kind: 'sheet', index };
    }
    const { photo, laid } = getRoom();
    if (!photos[photo]) return { kind: 'table' };
    return pickIn(photos[photo], (x - laid.x) / laid.k, (y - laid.y) / laid.k, view.place === 'home' ? front : view.author, view.place === 'author');
  }
  function click(target: Target) {
    if (target.kind === 'print') {
      if (view.scene !== null) return onEvent({ type: 'scene', scene: null });
      send(1);
      seek();
    } else if (view.place === 'archive' && view.older) onEvent({ type: 'older', older: null });
    else if (target.kind === 'ring') {
      if (view.place === 'racing' && target.index === view.game) return onEvent({ type: 'open-game', game: target.index });
      onEvent({ type: 'elect', game: target.index });
      if (view.place !== 'racing') onEvent({ type: 'go', place: 'racing' });
    } else if (target.kind === 'wedge') {
      if (view.place === 'orbitarium') return onEvent({ type: 'open-author', author: target.index });
      onEvent({ type: 'author', author: target.index });
      onEvent({ type: 'go', place: 'orbitarium' });
    } else if (target.kind === 'sheet') {
      if (promptKeys[target.index] !== view.prompt) onEvent({ type: 'prompt', prompt: target.index });
    } else if (target.kind === 'drawer') onEvent({ type: 'go', place: 'prompts' });
  }
  /** What does not move in a photo stays still in the hand, too. */
  const nothing: Grip = { piece: 'light', move() {}, drop() {} };
  function row(x0: number): Grip {
    const start = lap.x;
    const wide = Math.max(40, frame.front.w);
    held = true;
    lap.speed = HELD;
    return {
      piece: 'rings',
      move(x) {
        lap.target = start - (x - x0) / wide;
      },
      drop() {
        held = false;
        lap.speed = LOOSE;
        lap.target = Math.round(prefersReducedMotion() ? lap.x : lap.x + (2 * lap.v) / LOOSE);
      }
    };
  }
  function print(x0: number, index: number): Grip {
    const way = wayOut(layout, view.other !== null, index);
    const start = Math.round(lap.target);
    held = true;
    return {
      piece: 'print',
      move(x) {
        const now = performance.now();
        const share = clamp((x - x0) / way, -1, 1);
        if (now > pulled.at + 8) pulled = { at: now, before: share, speed: pull === null ? 0 : ((share - pulled.before) * 1000) / (now - pulled.at) };
        pull = share;
      },
      drop() {
        held = false;
        const share = pull ?? 0;
        pull = null;
        const goes = Math.abs(share) > FAR ? pulled.speed * Math.sign(share) > -PUSH : pulled.speed * Math.sign(share) > PUSH;
        if (!goes) return;
        // A fixed scene that is put aside shows the photo the lap was on.
        if (view.scene !== null) return onEvent({ type: 'scene', scene: null });
        lap.speed = SENT;
        lap.target = start - Math.sign(share);
        seek();
      }
    };
  }
  function planet(x0: number, y0: number): Grip {
    const start = [turn.x, tilt.x];
    const { r } = frame.globe;
    held = true;
    turn.speed = tilt.speed = HELD;
    return {
      piece: 'planet',
      move(x, y) {
        turn.target = start[0] + (x - x0) / r;
        tilt.target = clamp(start[1] + (y - y0) / r, -TILT, TILT);
      },
      drop() {
        held = false;
        turn.speed = tilt.speed = LOOSE;
        if (prefersReducedMotion()) return;
        turn.target = turn.x + (2 * turn.v) / LOOSE;
        tilt.target = clamp(tilt.x + (2 * tilt.v) / LOOSE, -TILT, TILT);
      }
    };
  }
  /** The globe of a photo cannot turn, but the hand that crosses it goes from author to author. */
  function globe(x0: number): Grip {
    let from = x0;
    return {
      piece: 'globe',
      move(x) {
        const steps = Math.trunc((x - from) / (STEP * frame.globe.r));
        if (!steps) return;
        from += steps * STEP * frame.globe.r;
        studio.turnGlobe(-steps);
      },
      drop() {}
    };
  }
  function slideTable(x0: number): Grip {
    const start = slide.x;
    const pitch = laidTable?.deal.pitch ?? 0;
    held = true;
    slide.speed = HELD;
    return {
      piece: 'print',
      move(x) {
        slide.target = clamp(start - (x - x0) / pitch, -0.1, 1.1);
      },
      drop() {
        held = false;
        slide.speed = 7;
        slide.target = clamp(Math.round(slide.x + slide.v * 0.22), 0, 1);
      }
    };
  }
  function grab(target: Target, x: number, y: number): Grip {
    if (target.kind === 'ring' && view.place === 'racing') return row(x);
    if (target.kind === 'print') return print(x, target.index);
    if (target.kind === 'planet') return planet(x, y);
    if (target.kind === 'wedge' && view.place === 'orbitarium') return globe(x);
    if (view.place === 'archive' && laidTable?.deal.pitch) return slideTable(x);
    return nothing;
  }
  setHands(floor => {
    const input = createInput({
      canvas: floor,
      at, grab, click,
      point: target => {
        floor.style.cursor = !target || target.kind === 'table' ? '' : target.kind === 'print' || target.kind === 'planet' ? 'grab' : 'pointer';
      },
      released: ({ piece }) => piece === 'rings' && seek(),
      open: () => true,
      touch: wake,
      emit: event => event.type === 'drag' && event.piece === 'light' ? undefined : onEvent(event)
    });
    return input.dispose;
  });

  /* ---------- the page ---------- */
  /** Whoever comes from the opening meets the author whose wedge was in front there. */
  let fresh = true;
  function change(before: View | null) {
    if (view.place === 'author' && (!before || before.place !== 'author' || before.body !== view.body)) {
      for (const each of [turn, tilt]) Object.assign(each, { x: 0, v: 0, target: 0, speed: SENT });
    }
    const chosen = Math.max(0, promptKeys.indexOf(view.prompt));
    const came = before?.place !== view.place;
    behind.forEach((each, i) => {
      each.target = i === chosen ? 0 : 1;
      if (came) settle(each);
    });
    lifted.forEach(({ over, picked }, i) => {
      picked.target = olderRuns[i].key === view.older ? 1 : 0;
      if (view.place !== 'archive') over.target = 0;
    });
    if (came) {
      Object.assign(slide, { x: 0, v: 0, target: 0 });
      pull = null;
    }
    if (view.place === 'orbitarium' && fresh && before?.place === 'home') queueMicrotask(() => onEvent({ type: 'author', author: front }));
    if (view.place === 'orbitarium' || view.place === 'author') fresh = false;
  }
  change(null);
  place(false);

  const studio: Studio = {
    live: false,
    ready: true,
    async load() {
      const { photo, laid } = getRoom();
      await Promise.all([photo && loadImage(fileOf(photo, laid.k)), insist(() => import('./Room'))]);
      window.setTimeout(wake, REST);
    },
    update(next, nextLayout) {
      const before = view;
      view = { ...next };
      layout = nextLayout;
      change(before);
      if (prefersReducedMotion()) springs.forEach(settle);
      place(false);
      if (springs.some(({ x, target, v }) => x !== target || v)) wake();
    },
    enter() {},
    hint(section) {
      const next = section && { ...view, place: section };
      const photo = next && photoOf(next, layout);
      // The photo of a place that is pointed at is on its way before the click.
      if (photo && photos[photo]) void loadImage(fileOf(photo, lay(photos[photo], section === 'archive' ? table().foot : frameIn(next, layout), layout).k));
    },
    point(target) {
      lifted.forEach(({ over }, i) => {
        over.target = target?.kind === 'older' && target.index === i ? 1 : 0;
      });
      wake();
    },
    turnGlobe(steps) {
      if (view.place === 'orbitarium') onEvent({ type: 'author', author: mod(view.author + steps, orbitArena.length) });
    },
    turnRings: send,
    turnToZone(zone) {
      const middle = (zone + 0.5) * (PHOTOS / 4);
      send(mod(middle - lap.target + PHOTOS / 2, PHOTOS) - PHOTOS / 2);
    },
    turnCrank() {},
    moveLight() {},
    resetLight() {},
    turnPlanet(degrees, up) {
      turn.speed = tilt.speed = 6;
      turn.target += degrees * RAD;
      tilt.target = clamp(tilt.target + up * RAD, -TILT, TILT);
      wake();
    },
    resetPlanet() {
      turn.speed = tilt.speed = 6;
      turn.target = Math.round(turn.target / (2 * Math.PI)) * 2 * Math.PI;
      tilt.target = 0;
      wake();
    },
    slide(part) {
      if (laidTable?.deal.pitch) slide.target = clamp(part, 0, 1);
      wake();
    },
    follow(fraction) {
      if (fraction === null) return send(0);
      const to = photoAt(arenaTracks[view.game].u, fraction);
      lap.target += mod(to - lap.target + PHOTOS / 2, PHOTOS) - PHOTOS / 2;
      wake();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(request);
      setHands(null);
    }
  };
  return studio;
}
