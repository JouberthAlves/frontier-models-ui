import { orbitArena } from '../../data/archive';
import { fineGlobeSrc, mapSrc, REST } from '../../data/assets';
import { clamp01, mix } from '../../lib/math';
import { AXIS, axisOf, FLOOR, LEAN, RING } from '../measures';
import { FRONT, frontWedge, part, turnTo } from '../pose';
import { box } from '../shots';
import { BALL, closeup, type Closeup } from './frame';
import { createGlide } from './glide';
import { leads } from './leads';
import type { PlaceMaker } from './place';

/** Where the rings rest: on the table, open enough to go around the foot of the base. */
const DOWN = FLOOR + RING.thickness + 0.004;
export const OPEN = 0.09;
const CLOSE = box(3.3, 2.95, 0.5, 0.5);
const SHOT: Closeup = {
  beside: { az: -0.2, el: 0.3, target: [0, 0, 0], wide: CLOSE, tall: CLOSE },
  over: { el: 0.2, top: axisOf(LEAN).multiplyScalar(AXIS.half) },
  subject: BALL,
  axis: true
};
/** On their way they open more, to pass the grip of the crank. */
const PASS = 0.2;
/** From where a wedge is in front at the start to where it looks at this camera. */
const TO_EYE = SHOT.beside.az - FRONT;
/** A globe slower than this is at rest, in radians a second. */
const SLOW = 0.02;

/** The rings go down to the table around the base, and the globe is alone in front of the camera. */
export const orbitarium: PlaceMaker = kit => {
  const { rig } = kit;
  const glide = createGlide(kit, layout => closeup(SHOT, layout, OPEN));
  /** Something that turns the globe is in the hand. */
  let held = false;
  let warm = 0;
  /** The Earth of the author in front, fetched before anybody opens it. */
  let near = '';
  /** The large paper of the globe, once it came. */
  const fine = { value: 0 };
  let asked = false;
  function fetchFine() {
    if (!fineGlobeSrc || asked) return;
    asked = true;
    void kit.pictures.load(
      fineGlobeSrc,
      texture => {
        kit.model.paper.uFine.value = texture;
        kit.show(fine);
      },
      { sharp: true }
    );
  }
  /** Together they take 55 MB of the GPU, and no other place shows them. */
  function release() {
    if (near) kit.pictures.release(near);
    near = '';
    if (!fineGlobeSrc) return;
    asked = false;
    fine.value = 0;
    kit.model.paper.uFineThere.value = 0;
    kit.model.paper.uFine.value = null;
    kit.pictures.release(fineGlobeSrc);
  }

  function fetchNear() {
    window.clearTimeout(warm);
    warm = window.setTimeout(() => {
      if (kit.view.place !== 'orbitarium') return;
      const src = mapSrc(orbitArena[kit.view.author].id, 'earth');
      if (src === near) return;
      // The open planet that is still on its way out is drawn with it.
      if (near && kit.amount('author')) return fetchNear();
      if (near) kit.pictures.release(near);
      near = src;
      void kit.pictures.load(src, () => {}, { around: true, sharp: true });
    }, REST * 4);
  }

  return {
    shot: glide.shot,
    update(view, before) {
      // The hand that turns the globe is ahead of the page, and whoever comes from another place keeps the wedge that was
      // in front there: `step` tells the page.
      const straight = kit.amount('orbitarium') === 1;
      const chosen = before ? before.author !== view.author : straight || view.place === 'author';
      if (chosen && !held) rig.face(view.author);
      fetchNear();
    },
    leave() {
      held = false;
      glide.forget();
      window.clearTimeout(warm);
    },
    prepare: async () => {
      if (fineGlobeSrc && kit.amount('orbitarium') < 1) kit.pictures.expect(fineGlobeSrc);
    },
    step() {
      if (kit.view.place !== 'orbitarium') return false;
      const going = glide.step();
      const author = frontWedge(rig.globe.target);
      if (author !== kit.view.author) kit.emit({ type: 'author', author });
      // Whatever turned it, the globe stops with a wedge in front.
      else if (!held && Math.abs(rig.globe.v) < SLOW && Math.abs(Math.sin((rig.globe.target - turnTo(author)) / 2)) > 1e-3) rig.face(author);
      return going;
    },
    pose(pose, amount) {
      const down = part(amount, 0.1, 1);
      pose.globe += TO_EYE * part(amount, 0, 0.9);
      pose.ringLean = mix(pose.ringLean, 0, part(amount, 0, 0.55));
      for (const ring of pose.rings) {
        ring.height = mix(ring.height, DOWN, down);
        ring.grow = mix(ring.grow, OPEN, down) + PASS * Math.sin(Math.PI * clamp01((down - 0.4) / 0.6));
      }
    },
    arrange(amount) {
      // After the usual one, and not for who is looking at an open planet.
      if (amount === 1 && kit.view.place === 'orbitarium' && kit.model.paper.uPaper.value) fetchFine();
      // The other places keep the paper of the opening: it does not get sharper at once when a journey starts.
      kit.model.paper.uFineThere.value = fine.value * part(amount, 0.2, 0.9);
    },
    write(_, amount) {
      if (!amount) release();
    },
    grab(target) {
      held = target.kind === 'wedge' || target.kind === 'crank';
      return null;
    },
    released() {
      held = false;
      rig.face(frontWedge(rig.globe.target));
    },
    click(target) {
      if (target.kind === 'wedge') kit.emit({ type: 'open-author', author: target.index });
      else leads(kit, target);
    }
  };
};
