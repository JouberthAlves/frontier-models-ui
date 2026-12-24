import { Vector3 } from 'three';
import { racingArena } from '../../data/archive';
import { clamp, clamp01, mix, RAD } from '../../lib/math';
import { createFine } from '../fine';
import { BASE, FLOOR, PHOTO, ringInner, RING, RINGS, RINGS_OUTER } from '../measures';
import { part } from '../pose';
import { boxAround } from '../report';
import { CREAM, GAP, hinge, photoFrame, ringEdges, ringPoint, standing, writePhoto } from '../rings';
import { circle, clearShot, fitShot, windowOf, type Shot } from '../shots';
import type { Layout, Target } from '../types';
import { AXIS_LINE } from './frame';
import type { PlaceMaker } from './place';

/** The stands with all the rows, and with the few that a small window has room for. */
interface Stands {
  rows: number;
  /** Room of the photos in front, over their share of the ring. In the elected row, twice as much. */
  room: number;
  /** Top of the first row, from the middle of the globe, and the air between two rows. */
  top: number;
  air: number;
  /** Elevation of the camera, in radians. */
  el: number;
}
const ALL: Stands = { rows: RINGS, room: 1.15, top: 0.75, air: 0.1, el: 0.17 };
const FEW: Stands = { rows: Math.min(3, RINGS), room: 1.5, top: 0.62, air: 0.12, el: 0.2 };
const LARGER = 2;
/** The camera stays on the side of the opening, and the photos look at it: from there the lamp lights them all. */
const AZ = -0.3;
/** How much each row stands in front of the one over it. */
const STEP = 0.1;
/** Photos stand between these angles from the one in front; past them they lie on their ring. */
const ARC: [number, number] = [-64 * RAD, 64 * RAD];
/** Beside the text the picture goes from the left end of the stands, which leaves the text alone, to this angle. */
const LAST = 36 * RAD;
/** Where the name of a row stands on its ledge: here, or further on where the window cuts the row by this many px. */
const NAME = -54 * RAD;
const INSIDE = 10;

const beside = (layout: Layout) => windowOf(layout).x > 0.08 * layout.width;
/** By the window alone: the text of the next place may not change the rows of this one on its way out. A window lower
 *  than this gives half of its width to the text (racing.css), and seven rows would be a line each. */
const LOW = 560;
const standsIn = ({ width, height }: Layout) => (width > height && height >= LOW ? ALL : FEW);

/** Radius of the outer edge of a ring in the stands. */
const edgeOf = (i: number) => RINGS_OUTER - (RINGS - 1 - i) * STEP;
/** Height of a print that shows a whole photo and fills its room. */
const tallOf = (i: number, room: number) => {
  const width = edgeOf(i) * room * PHOTO - GAP;
  return ((width * 9) / 16) / (1 - 2 * CREAM * (1 - 9 / 16));
};

/** The rings go level and open as stands, one step per game, and the photos stand up in a wave. */
export const racing: PlaceMaker = kit => {
  const { rig } = kit;
  const elected = racingArena.map((_, i) => kit.spring(i === kit.view.game ? 1 : 0, 7));
  const first = kit.spring(0, 5);
  const fine = createFine(kit);
  /** Photos that the hand raises: a new one comes up while the one before goes down. */
  const lifts = [0, 1].map(() => ({ ring: 0, photo: -1, much: kit.spring(0, 13) }));

  /** Every row: its foot, the height of its photos, their room, and how much it stands. The ones that have no place in
   *  the window lie down: under the last one, or inside the first, in its plane, as at the start. */
  function rowsIn(layout: Layout) {
    const stands = standsIn(layout);
    let y = stands.top;
    const rows = racingArena.map((_, i) => {
      const from = i - first.x;
      const stand = stands.rows === RINGS ? 1 : clamp01(from + 1) * clamp01(stands.rows - from);
      const room = mix(1, stands.room * mix(1, LARGER, elected[i].x), stand);
      const tall = tallOf(i, room);
      y -= tall * stand;
      const row = { foot: y, tall, room, stand, grow: edgeOf(i) - ringInner(i) - RING.width };
      y -= mix(from < 0 ? 0 : 0.045, stands.air, stand);
      return row;
    });
    // The first row leaves while the second one takes its place: what waits inside goes along from one to the other.
    const leaving = Math.max(0, Math.floor(first.x));
    const feet = rows.map(({ foot }) => foot);
    const inside = mix(feet[leaving], feet[Math.min(RINGS - 1, leaving + 1)], first.x - leaving);
    rows.slice(0, leaving + 1).forEach((row, i) => {
      row.foot = mix(inside, feet[i], row.stand);
      row.grow *= row.stand;
    });
    return rows;
  }

  function elect(game: number) {
    elected.forEach((s, i) => {
      s.target = i === game ? 1 : 0;
    });
    first.target = clamp(game - 1, 0, RINGS - FEW.rows);
  }

  function shot(layout: Layout) {
    const free = windowOf(layout);
    const { rows, room, air, el, top } = standsIn(layout);
    const last = RINGS - 1;
    const at = (i: number, angle: number, y: number) => new Vector3(edgeOf(i) * Math.sin(angle + AZ), y, edgeOf(i) * Math.cos(angle + AZ));
    // The same whichever rows are standing: the camera does not move while they change places.
    const middle = last - (rows - 1) / 2;
    const foot = top - (rows - 1) * (tallOf(middle, room) + air) - tallOf(middle, room * LARGER) - 0.05;
    const clear = (kept: Vector3[], shot: Shot) => clearShot(shot, layout, [circle(edgeOf(last), foot), circle(BASE.bottomRadius, FLOOR), AXIS_LINE], kept);
    if (beside(layout)) {
      const points = [-Math.PI / 2, 0, LAST].flatMap(a => [0, last].map(i => at(i, a, i ? foot : top)));
      // With few rows the base shows under them, and nothing may be written over it.
      if (rows < RINGS) points.push(...circle(BASE.bottomRadius, FLOOR));
      return clear(points, fitShot(points, AZ, el, { ...free, y: free.y + 0.07 * free.h, h: 0.9 * free.h }, layout));
    }
    // Over the text it is the whole model, down to the table: the text needs that open. The rows leave by both sides.
    const points = [new Vector3(0, 1, 0), ...circle(BASE.bottomRadius, FLOOR), at(last, 0, foot)];
    return clear(points, fitShot(points, AZ, el, { ...free, y: free.y + 4, h: free.h - 8 }, layout));
  }

  function raise(target: Target | null) {
    const { ring, photo } = target?.kind === 'ring' ? { ring: target.index, photo: target.photo ?? -1 } : { ring: 0, photo: -1 };
    if (photo >= 0 && !lifts.some(lift => lift.ring === ring && lift.photo === photo)) {
      const [low] = [...lifts].sort((a, b) => a.much.x - b.much.x);
      low.much.x = low.much.v = 0;
      Object.assign(low, { ring, photo });
    }
    for (const lift of lifts) lift.much.target = lift.photo >= 0 && lift.ring === ring && lift.photo === photo ? 1 : 0;
  }

  const point = new Vector3();
  const front = photoFrame();
  return {
    shot,
    update(view, before) {
      elect(view.game);
      if (before && before.game !== view.game) fine.release(before.game);
      if (before) return;
      first.x = first.target;
      // The model at the start turns freely: here the lap stops on a photo.
      rig.turnLap(0);
    },
    leave() {
      raise(null);
    },
    pose(pose, amount) {
      const open = part(amount, 0, 0.75);
      const wave = part(amount, 0.35, 1);
      pose.ringLean = mix(pose.ringLean, 0, part(amount, 0, 0.6));
      pose.ringTurn = mix(pose.ringTurn, AZ, open);
      pose.whole = mix(pose.whole, 1, wave);
      pose.arc[0] = ARC[0];
      pose.arc[1] = ARC[1];
      rowsIn(kit.layout).forEach(({ foot, tall, room, stand, grow }, i) => {
        const ring = pose.rings[i];
        ring.height = mix(ring.height, foot, open);
        ring.raised *= 1 - open;
        ring.grow = mix(ring.grow, grow, open);
        ring.fan = mix(ring.fan, room, open);
        ring.stand = mix(ring.stand, stand, wave);
        ring.tall = mix(ring.tall, tall, wave);
        ring.elected = mix(ring.elected, elected[i].x, wave);
        lifts.forEach((lift, k) => {
          if (lift.ring !== i) return;
          ring.lifts[2 * k] = lift.photo;
          ring.lifts[2 * k + 1] = lift.much.x;
        });
      });
    },
    arrange() {
      const { view, pose, camera } = kit;
      if (view.place !== 'racing' || kit.amount('racing') < 1) return;
      const density = Math.max(window.devicePixelRatio, 1.5);
      const px = (ring: number) => {
        writePhoto(pose, ring, rig.photo(), front);
        return (front.width * camera.focal * density) / (camera.distance - hinge(ring, pose.rings[ring]));
      };
      // The elected row first: it is the one that is looked at.
      kit.sheets.want(view.game, px(view.game));
      pose.rings.forEach(({ stand }, ring) => stand > 0.5 && kit.sheets.want(ring, px(ring)));
      if (elected[view.game].x < 0.9 || Math.abs(rig.lap.x - rig.lap.target) > 0.1) return;
      fine.want(view.game, rig.photo(), px(view.game));
    },
    point: raise,
    click(target) {
      if (target.kind !== 'ring') return;
      kit.emit(target.index === kit.view.game ? { type: 'open-game', game: target.index } : { type: 'elect', game: target.index });
    },
    // The row follows the hand to the px: the photo under it stays under it.
    grab(target, x0) {
      const { pose, camera } = kit;
      if (target.kind !== 'ring') return null;
      const ring = pose.rings[target.index];
      if (standing(ring, pose.arc, 0) < 0.5) return null;
      const r = hinge(target.index, ring);
      const wide = (r * ring.fan * PHOTO * camera.focal) / (camera.distance - r);
      const start = rig.lap.x;
      rig.hold(rig.lap);
      return {
        piece: 'rings',
        move(x) {
          rig.lap.target = start - (x - x0) / wide;
        },
        drop: () => rig.release(rig.lap)
      };
    },
    released() {
      rig.lap.target = Math.round(rig.lap.target);
    },
    write(frame, amount) {
      if (!amount) {
        kit.sheets.release();
        return fine.release(kit.view.game);
      }
      const { pose, camera, view } = kit;
      frame.rows.forEach((row, i) => {
        const { height, tall, stand } = pose.rings[i];
        const [, outer] = ringEdges(pose, i);
        const at = (angle: number, up: number) => camera.project(ringPoint(pose, outer, angle, height + up, point));
        let angle = NAME;
        while (angle < 0 && at(angle, 0).x < INSIDE) angle += RAD;
        const [start, on, top] = [at(angle, -RING.thickness / 2), at(angle + 0.26, -RING.thickness / 2), at(angle, tall)];
        Object.assign(row, { x: start.x, y: start.y, turn: Math.atan2(on.y - start.y, on.x - start.x), h: start.y - top.y, there: stand });
        Object.assign(row.photo, at(0, tall / 2));
      });
      // The place in front, not the photo that is passing through it: what the page puts under it stays still.
      const { middle, right, up, width, height } = writePhoto(pose, view.game, pose.lap, front);
      const corner = (a: number, b: number) => camera.project(point.copy(middle).addScaledVector(right, (a * width) / 2).addScaledVector(up, (b * height) / 2));
      boxAround([corner(-1, -1), corner(1, -1), corner(-1, 1), corner(1, 1)], frame.front);
      // Around all of the stands, not only their last ring.
      const above = camera.project(ringPoint(pose, ringEdges(pose, 0)[1], Math.PI, pose.rings[0].height + pose.rings[0].tall, point)).y;
      const { rings } = frame;
      rings.h += Math.max(0, rings.y - above);
      rings.y = Math.min(rings.y, above);
    },
    dispose: () => fine.dispose()
  };
};
