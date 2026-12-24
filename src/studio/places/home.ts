import { Vector3 } from 'three';
import { BASE, FLOOR } from '../measures';
import { circle, clearShot, shotOf, windowOf, type Stance } from '../shots';
import type { Layout, Rect, Section } from '../types';
import { AXIS_LINE, leaningRings, outlineOf } from './frame';
import { leads } from './leads';
import type { PlaceMaker } from './place';

/** Photos a second while the menu points at the racing games, and for how many seconds: a pointer may be left there. */
const WHIRL = 1.5;
const SHOW = 10;
/** What the model does when the menu points at a part of it. */
const ANSWER = { lift: 0.075, raise: 0.1, drawer: 0.2 };

/**
 * The box is measured on the mockup (2000 x 1125, globe of 243 px centred on 1405, 465): it goes from the right edge
 * of the title to the right edge of the window, which cuts the rings. In a narrow window beside the text a little more
 * may leave by the right, never by the left; over the text the rings may leave by both sides.
 */
const STANCE: Stance = {
  az: -0.3,
  el: 0.36,
  target: [0, 0, 0],
  wide: { width: 5.79, height: 4.63, x: 0.577, y: 0.413 },
  beside: { width: 5.2, height: 4.63, x: 0.642, y: 0.413 },
  tall: { width: 4.2, height: 4.35, x: 0.506, y: 0.38 }
};
/** Width over height of the free window from which the model is framed as in the mockup. */
const LYING = 1.2;

/** Beside the text the model keeps the shape of the lying window: in a squarish one it would take the upright shot,
 *  with the rings going under the letters. The rest goes above and below. */
function frame(layout: Layout): Rect {
  const free = windowOf(layout);
  if (free.x <= 0.08 * layout.width) return free;
  const h = Math.min(free.h, free.w / LYING);
  return { ...free, y: free.y + (free.h - h) / 2, h };
}

/** The approved opening. */
export const home: PlaceMaker = kit => {
  const { rig } = kit;
  const lift = kit.spring(0, 7);
  const drawer = kit.spring(0, 7);
  const whirl = kit.spring(0, 3);
  const raise = kit.spring(0, 4);
  let pointed: Section | null = null;
  let whirled = 0;

  function hint(section: Section | null) {
    if (section === pointed) return;
    if (section === 'orbitarium') rig.turnWedges(-1);
    pointed = section;
    rig.touch();
    lift.target = section === 'racing' ? ANSWER.lift : 0;
    whirl.target = section === 'racing' && !kit.reduced() ? 1 : 0;
    whirled = 0;
    raise.target = section === 'archive' ? ANSWER.raise : 0;
    drawer.target = section === 'prompts' ? ANSWER.drawer : 0;
  }

  return {
    plain: true,
    idles: true,
    shot(layout) {
      const shot = shotOf(STANCE, layout, frame(layout));
      return { ...clearShot(shot, layout, [leaningRings(0), circle(BASE.bottomRadius, FLOOR), AXIS_LINE], outlineOf(shot, [1, 1])), el: shot.el + raise.x };
    },
    /** Exactly above the model, with all the rings in the picture. It stands where the title leaves room: the name is
     *  landing at that moment, and ink over the dark rings would not read. */
    entry(layout) {
      const { x, y, w, h } = frame(layout);
      return { az: 0, el: Math.PI / 2, target: new Vector3(), x: x + w / 2, y: y + h / 2, scale: Math.min(w, h, layout.height * 0.94) / 6.3 };
    },
    leave: () => hint(null),
    hint,
    step(dt) {
      if (whirl.x > 0) rig.carry(rig.lap, whirl.x * WHIRL * dt);
      whirled += dt;
      if (whirled > SHOW) whirl.target = 0;
      return whirl.x > 0;
    },
    // Added, not blended: what is left of an answer fades by its own spring when the visitor leaves.
    pose(pose) {
      for (const ring of pose.rings) ring.height += lift.x;
      pose.drawer = Math.max(pose.drawer, drawer.x);
    },
    click: target => leads(kit, target)
  };
};
