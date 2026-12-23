import { Vector3 } from 'three';
import { mod, RAD } from '../lib/math';
import type { Camera } from './camera';
import type { Lamp } from './lamp';
import { CRANK, PHOTO, PHOTOS, PRINT, RING, ringMiddle, RINGS, RINGS_OUTER, WEDGES } from './measures';
import { wedgeAngle, type Model, type Pose } from './model';
import type { Frame, Rect } from './types';

const AROUND = 48;

/** Says where every piece is on the page. The same object every frame. */
export function createReport(camera: Camera, lamp: Lamp, model: Model) {
  const frame: Frame = {
    rows: Array.from({ length: RINGS }, () => ({ x: 0, y: 0, h: 0 })),
    wedges: Array.from({ length: WEDGES }, () => ({ x: 0, y: 0, facing: 0 })),
    globe: { x: 0, y: 0, r: 0 },
    rings: { x: 0, y: 0, w: 0, h: 0 },
    crank: { x: 0, y: 0 },
    front: { x: 0, y: 0, w: 0, h: 0 },
    lap: 0,
    photo: 0,
    zone: 0,
    spin: { turn: 0, tilt: 0 },
    light: { around: 0, height: 0, shadow: { x: 0, y: 0 } }
  };
  const point = new Vector3();
  const way = new Vector3();

  /** Point of a ring on the page. `angle`: from the front of the model, to the right. */
  const onRing = (ring: number, r: number, angle: number) =>
    camera.project(model.rings[ring].group.localToWorld(point.set(r * Math.sin(angle), RING.y, r * Math.cos(angle))));

  function around(points: { x: number; y: number }[], out: Rect) {
    const xs = points.map(({ x }) => x);
    const ys = points.map(({ y }) => y);
    out.x = Math.min(...xs);
    out.y = Math.min(...ys);
    out.w = Math.max(...xs) - out.x;
    out.h = Math.max(...ys) - out.y;
  }

  return {
    frame,
    write(pose: Pose, game: number): Frame {
      const middle = camera.project(point.set(0, 0, 0));
      const eye = camera.lens.position;
      const depth = -way.copy(eye).negate().dot(camera.back);
      frame.globe.x = middle.x;
      frame.globe.y = middle.y;
      // The outline of a ball is a little larger than its radius at that distance.
      frame.globe.r = camera.focal / Math.sqrt(Math.max(0.1, depth * depth - 1));

      frame.wedges.forEach((wedge, i) => {
        const angle = wedgeAngle(pose, i);
        model.leaning.localToWorld(point.set(Math.sin(angle), 0.25, Math.cos(angle)).normalize());
        wedge.facing = way.copy(eye).sub(point).normalize().dot(point);
        Object.assign(wedge, camera.project(point));
      });

      around(
        Array.from({ length: AROUND }, (_, k) => onRing(RINGS - 1, RINGS_OUTER, (k / AROUND) * Math.PI * 2)),
        frame.rings
      );
      frame.rows.forEach((row, i) => {
        const [low, high] = [onRing(i, ringMiddle(i) + PRINT.height / 2, 0), onRing(i, ringMiddle(i) - PRINT.height / 2, 0)];
        row.h = Math.abs(low.y - high.y);
        const left = onRing(i, ringMiddle(i), -Math.PI / 2);
        row.x = left.x;
        row.y = left.y;
      });

      const arm = CRANK.arm;
      Object.assign(frame.crank, camera.project(point.set(CRANK.x + arm * Math.cos(pose.crank), (CRANK.gripLow + CRANK.gripHigh) / 2, CRANK.z + arm * Math.sin(pose.crank))));

      frame.lap = mod(pose.lap, PHOTOS);
      frame.photo = mod(Math.round(pose.lap), PHOTOS);
      frame.zone = Math.floor(frame.photo / (PHOTOS / 4));
      const off = (Math.round(pose.lap) - pose.lap) * PHOTO;
      const half = PHOTO / 2;
      around(
        [-half, 0, half].flatMap(a => [-1, 1].map(s => onRing(game, ringMiddle(game) + (s * PRINT.height) / 2, off + a))),
        frame.front
      );

      const light = lamp.way();
      frame.light.around = Math.atan2(light.x, light.z) / RAD;
      frame.light.height = Math.asin(light.y) / RAD;
      const [x, y] = [-light.dot(camera.right), light.dot(camera.up)];
      const long = Math.hypot(x, y) || 1;
      frame.light.shadow.x = x / long;
      frame.light.shadow.y = y / long;
      return frame;
    }
  };
}
