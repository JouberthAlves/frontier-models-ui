import { Matrix3, Matrix4, Quaternion, Vector3 } from 'three';
import { orbitArena } from '../../data/archive';
import { largeMapSrc, mapSrc, wantsLarge } from '../../data/assets';
import { poseOf } from '../../data/poses';
import { clamp, clamp01, mix, mod, RAD, smooth, type Spring } from '../../lib/math';
import { part, sweepAngle } from '../pose';
import { box, mixShots, type Subject } from '../shots';
import type { Frame, View } from '../types';
import { closeup, type Closeup } from './frame';
import { createLargeMaps } from './largeMaps';
import { leads } from './leads';
import { OPEN } from './orbitarium';
import type { PlaceMaker } from './place';
import { createPlanet, mixShapes, seat, shapeOf, standing, VIEW, type Print } from './planet';
import { createSaturn } from './saturn';

/** The planet alone, and with its rings: the camera steps back for them. */
const view = (box: Subject, radius: number, reach: Closeup['reach']): Closeup => ({
  beside: { ...VIEW, target: [0, 0, 0], wide: box, tall: box },
  over: { el: VIEW.el, top: new Vector3(0, 1.02, 0), radius },
  reach
});
const SHOT = { ball: view(box(2.95, 2.85, 0.52, 0.47), 1, [1.02, 1.02]), rings: view(box(5.4, 3.6, 0.5, 0.42), 2.45, [2.45, 1.7]) };
/** px over the globe for the names of two authors. */
const NAMES = 34;
/** How high the globe jumps while the axis leaves it, and how far the hand may tilt it. */
const HOP = 0.16;
const TILT = 65 * RAD;
/** Speeds of the springs: in the hand, let go, and sent by a key. */
const [HELD, LOOSE, SENT] = [15, 4.2, 6];
/** Seconds a rib takes to cross the globe. */
const CROSSING = 0.95;
/** Turn that is left when the globe comes down on its ring: it rolls to rest there. */
const ROLL = -0.7;

interface Hand {
  turn: Spring;
  tilt: Spring;
}

/** The globe leaves its axis and rests on a black ring, like a ball on a stand, while a rib crosses it and leaves one
 *  planet behind. It turns under the hand both ways. */
export const author: PlaceMaker = kit => {
  const { model, light } = kit;
  const planet = createPlanet(kit);
  const saturn = createSaturn(kit);
  const large = createLargeMaps(kit);
  planet.root.add(...saturn.meshes);

  const hands: Hand[] = [0, 1].map(() => ({ turn: kit.spring(0, SENT), tilt: kit.spring(0, SENT) }));
  /** What is on the globe, what a rib is wiping, and what comes after it. */
  let now: Print | null = null;
  let was: Print | null = null;
  let next: Print | null = null;
  /** The last one that was asked for: its maps may still be on their way. */
  let coming: Print | null = null;
  let hand = hands[0];
  let before = hands[1];
  /** Way of the rib that uncovers the planet, and of the one that changes it. 0 to 1. */
  let opened = 0;
  let changed = 1;
  /** 1: a rib stands in the middle, with a second author to its right. */
  const divide = kit.spring(0, 6.5);
  const rings = kit.spring(0, 6);
  const wide = kit.spring(0, 4);
  /** Whose rings are out, or coming. */
  let ringed: Print | null = null;
  /** Maps on the GPU. */
  const held = new Set<string>();

  const [nowTurn, wasTurn] = [new Quaternion(), new Quaternion()];
  const [form, nowForm, wasForm, ball] = [new Matrix3(), new Matrix3(), new Matrix3(), new Matrix3()];
  const middle = new Vector3();
  const [lean, inverse] = [new Matrix4(), new Matrix4()];

  const src = (print: Print, side: 'left' | 'right') => mapSrc(orbitArena[print[side] ?? print.left].id, print.body);
  const largeSrc = (print: Print, side: 'left' | 'right') => largeMapSrc(orbitArena[print[side] ?? print.left].id, print.body);
  const largeOf = (print: Print) => (['left', 'right'] as const).map(side => large.of(largeSrc(print, side) ?? ''));
  const same = (a: Print | null, b: Print) => a !== null && a.body === b.body && a.left === b.left && a.right === b.right;
  const wanted = ({ author: left, other, body }: View): Print => ({ body, left, right: other === left ? null : other, maps: [null, null] });

  /* ---------- what is printed ---------- */
  /** Brings what the page asks for, and lays it on the globe once all of it is there. */
  function request() {
    const print = wanted(kit.view);
    coming = print;
    if (print.body === 'saturn') [print.left, print.right].forEach(who => who !== null && void saturn.load(who));
    const sides = print.right === null ? (['left'] as const) : (['left', 'right'] as const);
    return Promise.all(
      sides.map((side, i) =>
        kit.pictures.load(
          src(print, side),
          texture => {
            held.add(src(print, side));
            print.maps[i] = texture;
            const complete = sides.every((_, k) => print.maps[k]);
            if (complete && kit.view.place === 'author' && same(print, wanted(kit.view))) lay(print);
          },
          { around: true, sharp: true }
        )
      )
    );
  }

  function lay(print: Print) {
    if (same(now, print) || same(next, print)) return;
    if (!now) {
      now = print;
      for (const spring of [hand.turn, hand.tilt]) spring.x = spring.target = spring.v = 0;
      divide.x = divide.target = print.right === null ? 0 : 1;
      // The visitor came straight here: nothing to uncover.
      if (kit.amount('author') === 1) opened = 1;
    } else if (now.body === print.body && now.left === print.left && changed === 1 && (now.right === null || print.right === null || divide.target === 0)) {
      if (print.right !== null) now = print;
      divide.target = print.right === null ? 0 : 1;
    } else if (changed < 1) next = print;
    else change(print);
    kit.wake();
  }
  function change(print: Print) {
    if (!now) return;
    was = now;
    now = print;
    next = null;
    const kept = was.body === print.body;
    [before, hand] = [hand, before];
    for (const key of ['turn', 'tilt'] as const) Object.assign(hand[key], kept ? before[key] : { x: 0, v: 0, target: 0 }, { speed: SENT });
    divide.target = print.right === null ? 0 : 1;
    if (kit.reduced()) was = null;
    else changed = 0;
  }
  /** Lets go of the maps that nothing shows any more. */
  function tidy(keep: (Print | null)[]) {
    large.keep(keep.flatMap(print => (print ? [largeSrc(print, 'left') ?? '', largeSrc(print, 'right') ?? ''] : [])));
    const used = new Set(keep.flatMap(print => (print ? [src(print, 'left'), src(print, 'right')] : [])));
    // The way back, and the way in again, go by the Earth of the author.
    if (kit.amount('orbitarium')) used.add(mapSrc(orbitArena[kit.view.author].id, 'earth'));
    for (const file of held)
      if (!used.has(file)) {
        kit.pictures.release(file);
        held.delete(file);
      }
  }
  /** The large maps of what is on the globe, once it is alone there and nothing moves. */
  function wantLarge(): string[] | null {
    const print = wanted(kit.view);
    const { turn, tilt } = hand;
    if (kit.view.place !== 'author' || kit.amount('author') < 1 || opened < 1 || changed < 1 || turn.v || tilt.v || divide.v) return null;
    if (!now || now.body !== print.body || now.left !== print.left || (print.right !== null && now.right !== print.right)) return null;
    return [largeSrc(print, 'left'), print.right === null ? null : largeSrc(print, 'right')].filter(src => src !== null);
  }
  function close() {
    now = was = next = coming = ringed = null;
    opened = 0;
    changed = 1;
    divide.x = divide.target = rings.x = rings.target = wide.x = wide.target = 0;
    model.globe.matrixAutoUpdate = true;
    light.uBallIn.value.identity();
    light.uVeilAt.value.w = 0;
    tidy([]);
  }

  /** How much of the globe the first rib uncovered: never ahead of the journey, so that nothing is left on the way out. */
  const uncovered = (amount: number) => Math.min(smooth(opened), part(amount, 0.12, 0.9));

  const [point, north] = [new Vector3(), new Vector3()];
  /** Highest px of the globe and, once they are out, of its rings. */
  function crown({ y, r }: Frame['globe']): number {
    const size = light.uVeilSize.value;
    const reach = Math.max(size.y, divide.x > 0.5 ? size.w : 0);
    if (light.uVeilAt.value.w < 0.01 || reach < 1) return y - r;
    // The point of a circle that lies furthest up in the picture.
    north.copy(light.uVeilAxis.value);
    point.copy(kit.camera.up).addScaledVector(north, -kit.camera.up.dot(north)).setLength(reach).add(light.uBall.value);
    return Math.min(y - r, kit.camera.project(point).y);
  }

  /* ---------- the hand ---------- */
  function push(degrees: number, up: number) {
    hand.turn.speed = hand.tilt.speed = SENT;
    hand.turn.target += degrees * RAD;
    hand.tilt.target = clamp(hand.tilt.target + up * RAD, -TILT, TILT);
  }

  return {
    on: 'orbitarium',
    root: planet.root,
    shot(layout) {
      const [near, far] = [SHOT.ball, SHOT.rings].map(view => mixShots(closeup(view, layout, OPEN), closeup(view, layout, OPEN, NAMES), divide.x));
      return mixShots(near, far, wide.x);
    },
    prepare: async () => {
      if (kit.view.place === 'author') await request();
    },
    update: () => void request(),
    step(dt, amount) {
      const open = kit.view.place === 'author';
      if (now && open && opened < 1 && amount > 0.12) opened = kit.reduced() ? 1 : clamp01(opened + dt / CROSSING);
      if (changed < 1) {
        // Someone who already asked for the next one does not wait for the whole way.
        changed = clamp01(changed + (dt / CROSSING) * (next ? 2.4 : 1));
        if (changed === 1) {
          was = null;
          tidy([now, next, coming]);
          if (next) change(next);
        }
      }
      const half = changed > 0.45 && opened > 0.45;
      if (ringed !== now && rings.x < 0.001) {
        ringed = now?.body === 'saturn' ? now : null;
        if (ringed) void saturn.choose(ringed.left, ringed.right);
      } else if (ringed && now && ringed.left === now.left && ringed.body === now.body && ringed.right !== now.right && now.right !== null) {
        ringed = now;
        void saturn.choose(now.left, now.right);
      }
      rings.target = open && half && ringed && ringed === now ? 1 : 0;
      wide.target = now?.body === 'saturn' ? 1 : 0;
      return (opened < 1 && open && now !== null) || changed < 1;
    },
    pose(pose, amount) {
      const off = part(amount, 0, 0.55);
      pose.lean = mix(pose.lean, 0, part(amount, 0.1, 0.7));
      pose.axis = 1 - off;
      pose.cup = part(amount, 0.35, 0.9);
      pose.hop = HOP * Math.sin(Math.PI * amount) ** 2;
      if (!now) return;
      const share = uncovered(amount);
      pose.peel = share;
      const roll = kit.reduced() ? 0 : ROLL * (1 - part(amount, 0.2, 1)) + ROLL * 0.4 * (1 - smooth(opened));
      standing(now, hand.turn.x + roll, hand.tilt.x, nowTurn);
      shapeOf(now, nowTurn, divide.x, nowForm);
      form.copy(nowForm);
      if (was) {
        standing(was, before.turn.x, before.tilt.x, wasTurn);
        mixShapes(shapeOf(was, wasTurn, divide.x, wasForm), nowForm, smooth(changed), form);
      }
      mixShapes(ball.identity(), form, share, form);
      pose.hop += seat(form) * part(amount, 0.35, 0.95);
    },
    arrange(amount) {
      if (!now) return void (planet.root.visible = false);
      const share = uncovered(amount);
      const opening = share > 0 && share < 1;
      const rib = opening ? sweepAngle(share) : was ? sweepAngle(smooth(changed)) : null;
      middle.copy(light.uBall.value);
      if (share === 1) light.uPeel.value = 10;
      planet.print('Now', now, nowTurn, largeOf(now));
      if (was) planet.print('Was', was, wasTurn, largeOf(was));
      else planet.forget();
      const split = divide.x > 0.002 ? sweepAngle(1 - divide.x / 2) : null;
      // On the way out the moving rib takes the one in the middle with it.
      const taken = share === 0 || (opening && rib !== null && split !== null && split >= rib);
      planet.write(form, middle, share > 0, rib, taken ? null : split);
      saturn.write(Math.min(rings.x, part(amount, 0.3, 0.75)), ringed === now || !was ? nowTurn : wasTurn, middle, divide.x, planet.side);

      // The wedges take the form of the planet that comes over them.
      const { globe, leaning } = model;
      globe.matrixAutoUpdate = share === 0 || share === 1;
      if (globe.matrixAutoUpdate) return;
      globe.updateMatrix();
      lean.makeRotationZ(leaning.rotation.z);
      globe.matrix.setPosition(0, 0, 0).premultiply(lean).premultiply(planet.shape).premultiply(inverse.copy(lean).invert());
    },
    pick(eye, ray, offer) {
      const from = eye.clone().sub(light.uBall.value);
      const b = from.dot(ray);
      const c = from.dot(from) - 1;
      // A hair before the wedges: here the globe is one planet.
      if (b * b > c) offer(-b - Math.sqrt(b * b - c) - 0.01, () => ({ kind: 'planet' }));
      if (rings.x < 0.5 || !now) return;
      const north = light.uVeilAxis.value;
      const t = -from.dot(north) / ray.dot(north);
      const size = poseOf(orbitArena[now.left].id, 'saturn')?.rings;
      const r = from.addScaledVector(ray, t).length();
      if (size && t > 0 && r > size.inner && r < size.outer) offer(t, () => ({ kind: 'planet' }));
    },
    grab(target, x0, y0) {
      if (target.kind !== 'planet') return null;
      const { turn, tilt } = hand;
      const start = [turn.x, tilt.x];
      turn.speed = tilt.speed = HELD;
      return {
        piece: 'planet',
        move(x, y) {
          const unit = kit.camera.distance / kit.camera.focal;
          turn.target = start[0] + (x - x0) * unit;
          tilt.target = clamp(start[1] + (y - y0) * unit, -TILT, TILT);
        },
        drop() {
          turn.speed = tilt.speed = LOOSE;
          if (kit.reduced()) return;
          turn.target = turn.x + (2 * turn.v) / LOOSE;
          tilt.target = clamp(tilt.x + (2 * tilt.v) / LOOSE, -TILT, TILT);
        }
      };
    },
    click: target => leads(kit, target),
    turnPlanet: push,
    resetPlanet() {
      const { turn, tilt } = hand;
      turn.speed = tilt.speed = SENT;
      turn.target = Math.round(turn.target / (2 * Math.PI)) * 2 * Math.PI;
      tilt.target = 0;
    },
    write(frame, amount) {
      if (!amount) close();
      else if (wantsLarge(2 * frame.globe.r * Math.min(window.devicePixelRatio, 2))) large.settle(wantLarge);
      frame.crown = crown(frame.globe);
      frame.spin.turn = Math.round(mod(hand.turn.x / RAD + 180, 360) - 180);
      frame.spin.tilt = Math.round(hand.tilt.x / RAD);
    },
    dispose() {
      planet.dispose();
      saturn.dispose();
      large.dispose();
    }
  };
};
