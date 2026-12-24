import { Group, Matrix4, Quaternion, Vector3 } from 'three';
import { arenaTracks } from '../../data/tracks';
import { REST } from '../../data/assets';
import { fractionAt } from '../../lib/lap';
import { clamp01, mix, mod, RAD } from '../../lib/math';
import { along, createDeck, type Deck, type Picture, type Print } from '../deck';
import { PHOTOS, PRINT } from '../measures';
import { hitPaper } from '../pick';
import { part } from '../pose';
import { writeSlab } from '../report';
import { CREAM, photoFrame, writePhoto } from '../rings';
import { windowOf } from '../shots';
import type { Layout, Rect } from '../types';
import type { PlaceMaker } from './place';
import { MARGIN, spotsIn, TALL, TILT, type Spot } from './spots';

/** How close to the lens the prints are held, as a share of the way to the model. */
const DEPTH = 0.46;
/** Bend of the paper, in radians. */
const BEND = 0.055;
/** Air between two prints of the pile, over the width of one, and how much higher one that is moved goes. */
const AIR = 0.007;
const RISE = 0.022;
/** How far a print has to be from where it was to stay where the hand left it, and the push that also does, in prints
 *  per second. */
const FAR = 0.2;
const PUSH = 0.7;
/** Seconds between two prints while the lap runs under them. */
const BEAT = 0.17;
/** Shadow of the prints on the stands: how far from them it is thrown, as a share of the way to the lamp. */
const THROW = 0.5;

/** The photo in front leaves its ring and comes up to the camera as a large print, the first of a pile; the stands stay
 *  behind it, out of focus. With another game beside it, two piles go through the lap together. */
export const race: PlaceMaker = kit => {
  const { rig } = kit;
  const front = new Group();
  const root = new Group();
  const decks: [Deck, Deck] = [createDeck(kit, front), createDeck(kit, front)];
  /** Seen by the lamp and not by the lens: the shadow of each pile on the stands, as the sun would throw it. */
  const shades = decks.map(() => {
    const paper = kit.paper();
    paper.mesh.layers.set(1);
    paper.plate.modelOnly = true;
    root.add(paper.mesh);
    return paper;
  });
  /** 1: the other game stands beside the open one. */
  const pair = kit.spring(0, 5);
  const grip = kit.spring(0, 12);
  let [own, other] = [kit.view.game, 0];
  /** On the way: the photo that left its ring, or goes back to it. The rings may still be turning, and another game may
   *  be chosen already: the print has its own place all the same. */
  let seat: { game: number; photo: number } | null = null;
  /** The free window. It goes with the text of this place without a blow, and stays as it was on the way out: a print
   *  that leaves does not answer to the text of the next place. */
  const free = { x: kit.spring(0, 9), y: kit.spring(0, 9), w: kit.spring(0, 9), h: kit.spring(0, 9) };
  const page = { width: 0, height: 0 };
  function measure(at: Layout, now: boolean) {
    const box = windowOf(at);
    for (const side of ['x', 'y', 'w', 'h'] as const) {
      free[side].target = box[side];
      if (now) Object.assign(free[side], { x: box[side], v: 0 });
    }
    Object.assign(page, { width: at.width, height: at.height });
  }
  const room = (): Rect => ({ x: free.x.x, y: free.y.x, w: free.w.x, h: free.h.x });
  const spots = () => spotsIn(room());
  let shown: { photo: number; scene: number | null } = { photo: 0, scene: null };
  let held = false;
  let since = 1;
  let timer = 0;

  const games = () => [own, other];
  const seatOf = (k: number) => ({ game: k ? other : (seat?.game ?? own), photo: seat?.photo ?? mod(Math.round(kit.pose.lap), PHOTOS) });
  const active = () => (kit.view.other === null ? [0] : [0, 1]);
  const pictureOf = (k: number, { photo, scene } = shown): Picture => (scene === null ? { game: games()[k], photo } : { game: games()[k], scene });
  /** The photo the lap is on or going to. While it is far, the one it is passing, unless the prints are on their way too. */
  const lapPhoto = () => mod(Math.round(seat || Math.abs(rig.lap.target - rig.lap.x) < 1.2 ? rig.lap.target : rig.lap.x), PHOTOS);

  const density = () => Math.max(window.devicePixelRatio, 1.5);
  function fill(k: number) {
    // Before its first frame: a visitor who comes straight here gets the file in the size it is seen.
    decks[k].size(spots().one.w * density());
    decks[k].set(pictureOf(k), [1, 2].map(by => ({ game: games()[k], photo: along(shown.photo, -by) })));
  }
  /** Once the hand rests, the files of the photos to each side. */
  function expect() {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (kit.view.place !== 'race') return;
      for (const k of active()) decks[k].expect([1, -1].map(by => ({ game: games()[k], photo: along(shown.photo, by) })));
    }, REST * 3);
  }
  /** Brings a print on top of each pile, or takes the one on top away. */
  function deal(next: typeof shown, forward: boolean) {
    shown = next;
    for (const k of active()) {
      if (forward) decks[k].send(decks[k].bring(pictureOf(k)), 1);
      else decks[k].send(decks[k].lift(pictureOf(k)), 0);
    }
    since = 0;
    expect();
  }
  const seek = () => kit.emit({ type: 'seek', fraction: fractionAt(arenaTracks[kit.view.game].u, mod(Math.round(rig.lap.target), PHOTOS)) });

  /* ---------- where the prints are ---------- */
  const from = photoFrame();
  const [at, basis, turned, tilt, lies] = [new Vector3(), new Matrix4(), new Quaternion(), new Quaternion(), new Quaternion()];
  const [X, Y, Z] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
  const [normal, aside, middle, lamp, shade] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];

  /** `there`: the pile exists, though it may still be on its ring. */
  function lay(k: number, there: boolean, come: number, spot: Spot) {
    const { camera, pose } = kit;
    const deck = decks[k];
    deck.prints.forEach(({ paper }) => {
      paper.mesh.visible = false;
    });
    if (!there) return;
    const depth = camera.distance * DEPTH;
    const unit = depth / camera.focal;
    deck.size(spot.w * density());
    const { game, photo } = seatOf(k);
    writePhoto(pose, game, photo, from);
    from.middle.addScaledVector(from.out, PRINT.thickness);
    turned.setFromRotationMatrix(basis.makeBasis(camera.right, camera.up, camera.back));
    turned.multiply(tilt.setFromAxisAngle(Y, TILT.side)).multiply(tilt.setFromAxisAngle(X, TILT.back));
    normal.copy(Z).applyQuaternion(turned);
    aside.copy(X).applyQuaternion(turned);
    const fromTurn = new Quaternion().setFromRotationMatrix(basis.makeBasis(from.right, from.up, from.out));
    // The pile opens only when it is in the hand: on its way there is one print.
    const open = part(come, 0.7, 1);
    const out = page.width - spot.x + spot.w * 0.56;
    if (!held) deck.fill();
    for (const { one, rank, there: shows } of deck.seen()) {
      const { paper, on, lies: [angle, dx, dy] } = one;
      const { mesh, uniforms, plate } = paper;
      const away = 1 - on.x;
      camera.at(spot.x + dx * spot.w * open, spot.y + dy * spot.w * open, depth, at);
      // It slides in the plane of the pile, and high enough for its bend to clear the one under it.
      at.addScaledVector(aside, away * out * unit).addScaledVector(normal, spot.w * unit * (RISE * clamp01(away * 5) - rank * AIR * open));
      const small = 1 - 0.03 * clamp01(rank) * (1 - open) - 0.04 * (1 - shows);
      const wide = mix(from.width, spot.w * unit, come) * small;
      const tall = mix(from.height, spot.w * unit * TALL, come) * small;
      paper.size(wide, tall, mix(CREAM * from.height, spot.w * unit * MARGIN, come));
      mesh.position.copy(from.middle).lerp(at, come);
      if (open < 1) mesh.position.addScaledVector(normal, -0.004 * rank * (1 - open));
      mesh.quaternion.copy(fromTurn).slerp(turned, come).multiply(lies.setFromAxisAngle(Z, (angle * shows + away * 3 * RAD) * open));
      mesh.visible = true;
      uniforms.uBend.value = BEND * come;
      uniforms.uNear.value = come;
      uniforms.uRingOf.value = come < 0.5 ? game : -1;
      uniforms.uGrip.value = rank < 0.5 ? grip.x * 0.6 : 0;
      // Past the open print the other one would come up out of the dark.
      plate.strength = come * shows * Math.abs(1 - 2 * pair.x) ** 3;
      plate.near = true;
    }
  }
  /** The prints are closer to the visitor than the lamp is, so what they keep from the stands is thrown by a paper right
   *  over them, a little up the way of the light. */
  function throwShade(k: number, come: number, spot: Spot) {
    const { camera, light } = kit;
    const { mesh, plate, size } = shades[k];
    const depth = camera.distance - 2.9;
    camera.at(spot.x, spot.y, depth, middle);
    lamp.copy(light.uLamp.value).sub(middle);
    shade.copy(middle).addScaledVector(camera.right, 0.32).addScaledVector(camera.up, -0.36).addScaledVector(lamp, THROW);
    const wide = ((spot.w * depth) / camera.focal) * (1 - THROW);
    size(wide, wide * 0.58);
    mesh.position.copy(shade);
    mesh.quaternion.copy(turned);
    mesh.visible = come > 0;
    plate.strength = come * 0.9;
  }

  return {
    on: 'racing',
    front,
    root,
    shot: layout => kit.shot('racing', { ...layout, free: room() }),
    update(view, before) {
      const { width, height } = kit.layout;
      measure(kit.layout, !before || width !== page.width || height !== page.height);
      const same = own === view.game;
      own = view.game;
      if (view.other !== null && view.other !== other) {
        other = view.other;
        if (pair.x > 0.01) decks[1].send(decks[1].bring(pictureOf(1)), 1);
      }
      if (view.other !== null && before?.other == null) fill(1);
      pair.target = view.other === null ? 0 : 1;
      if (!before) {
        shown = { photo: mod(Math.round(rig.lap.target), PHOTOS), scene: view.scene };
        seat = { game: own, photo: shown.photo };
        fill(0);
        if (!kit.amount('race')) pair.x = pair.target;
        expect();
      } else if (!same) {
        shown = { photo: lapPhoto(), scene: view.scene };
        decks[0].send(decks[0].bring(pictureOf(0)), 1);
      }
    },
    // A scene has no place on the ring: on its way back the print shows the photo that belongs there.
    leave() {
      held = false;
      window.clearTimeout(timer);
      grip.target = 0;
      seat ??= { game: own, photo: shown.scene === null ? shown.photo : lapPhoto() };
      if (own === seat.game && shown.scene === null && shown.photo === seat.photo) return;
      own = seat.game;
      shown = { photo: seat.photo, scene: null };
      for (const k of pair.x > 0 ? [0, 1] : [0]) decks[k].change(pictureOf(k));
    },
    step(dt) {
      since += dt;
      const { view } = kit;
      if (held || view.place !== 'race') return held;
      const photo = lapPhoto();
      if (view.scene === shown.scene && (view.scene !== null || photo === shown.photo)) return false;
      if (since < BEAT) return true;
      if (view.scene !== shown.scene) deal({ photo, scene: view.scene }, view.scene !== null);
      else deal({ photo, scene: null }, mod(photo - shown.photo, PHOTOS) < PHOTOS / 2);
      return true;
    },
    pose(pose, amount) {
      if (!amount) return;
      if (amount === 1 && kit.view.place === 'race') seat = null;
      for (const k of pair.x > 0 ? [0, 1] : [0]) {
        const { game, photo } = seatOf(k);
        pose.rings[game].gone = photo;
      }
    },
    arrange(amount) {
      const come = part(amount, 0.04, 1);
      const { one, two } = spots();
      const spot = { x: mix(one.x, two[0].x, pair.x), y: mix(one.y, two[0].y, pair.x), w: mix(one.w, two[0].w, pair.x) };
      lay(0, amount > 0, come, spot);
      throwShade(0, come, spot);
      lay(1, amount > 0 && pair.x > 0, come * pair.x, two[1]);
      throwShade(1, come * pair.x, two[1]);
    },
    blur: amount => part(amount, 0.3, 1),
    point(target) {
      grip.target = target?.kind === 'print' ? 1 : 0;
    },
    pick(eye, ray, offer) {
      for (const k of active()) {
        const { mesh, uniforms } = decks[k].top().paper;
        const { x, y } = uniforms.uSize.value;
        if (mesh.visible) offer(hitPaper(mesh, x, y, eye, ray), () => ({ kind: 'print', index: k }));
      }
    },
    click(target) {
      if (target.kind !== 'print') return;
      if (shown.scene !== null) return kit.emit({ type: 'scene', scene: null });
      rig.turnLap(1);
      seek();
    },
    // A print follows the hand to the px. To the left the next one comes over the pile, to the right the one on top goes.
    grab(target, x0) {
      if (target.kind !== 'print') return null;
      const { one, two } = spots();
      const spot = kit.view.other === null ? one : two[target.index];
      const way = page.width - spot.x + spot.w * 0.56;
      const start = Math.round(rig.lap.target);
      const { scene } = shown;
      let moved: { prints: Print[]; forward: boolean } | null = null;
      held = true;
      rig.hold(rig.lap);
      const under = (by: number) => ({ photo: mod(start + (scene === null ? by : 0), PHOTOS), scene: null });
      const cancel = () => moved?.prints.forEach((print, i) => decks[active()[i]].send(print, moved?.forward ? 0 : 1));
      return {
        piece: 'print',
        move(x) {
          const share = (x - x0) / way;
          const forward = share < 0;
          if (!moved || moved.forward !== forward) {
            cancel();
            moved = { forward, prints: active().map(k => (forward ? decks[k].bring(pictureOf(k, under(1))) : decks[k].lift(pictureOf(k, under(-1))))) };
          }
          const on = Math.min(0.999, Math.max(0.001, forward ? -share : 1 - share));
          for (const print of moved.prints) {
            print.on.speed = 22;
            print.on.target = on;
          }
          if (scene === null) rig.lap.target = start - share;
        },
        drop() {
          held = false;
          rig.release(rig.lap);
          rig.lap.target = start;
          if (!moved) return;
          const { prints, forward } = moved;
          const { x, v } = prints[0].on;
          const done = forward ? (x > FAR && v > -PUSH) || v > PUSH : (x < 1 - FAR && v < PUSH) || v < -PUSH;
          prints.forEach((print, i) => decks[active()[i]].send(print, done === forward ? 1 : 0));
          if (!done) return;
          shown = under(forward ? 1 : -1);
          if (scene !== null) kit.emit({ type: 'scene', scene: null });
          else rig.lap.target = start + (forward ? 1 : -1);
          expect();
          seek();
        }
      };
    },
    released(piece) {
      if (piece === 'print') return;
      rig.lap.target = Math.round(rig.lap.target);
      if (piece === 'rings') seek();
    },
    prepare: async () => {
      if (kit.view.place === 'race') await decks[0].arrived();
    },
    write(frame, amount) {
      decks.forEach((deck, k) => {
        const { mesh, uniforms } = deck.top().paper;
        const { x, y } = uniforms.uSize.value;
        writeSlab(kit.camera, mesh, x, y, amount * (k ? pair.x : 1), frame.prints[k]);
        if (!amount) deck.release();
      });
    },
    dispose() {
      window.clearTimeout(timer);
      decks.forEach(deck => deck.dispose());
      shades.forEach(paper => paper.dispose());
    }
  };
};
