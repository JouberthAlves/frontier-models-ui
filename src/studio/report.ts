import { Vector3, type Object3D } from 'three';
import { olderRuns, promptKeys } from '../data/archive';
import { mod, RAD } from '../lib/math';
import type { Place } from '../state/store';
import type { Camera } from './camera';
import type { Lamp } from './lamp';
import { CRANK, PHOTOS, RINGS } from './measures';
import type { Model } from './model';
import { frontWedge, type Pose } from './pose';
import { ringEdges, ringPoint } from './rings';
import type { Frame, Rect, Slab } from './types';

const AROUND = 48;
const slab = (): Slab => ({ x: 0, y: 0, w: 0, h: 0, turn: 0, corners: Array<number>(8).fill(0), there: 0 });
const list = <T>(length: number, make: () => T): T[] => Array.from({ length }, make);

export const createFrame = (places: Place[]): Frame => ({
  there: Object.fromEntries(places.map(place => [place, 0])) as Record<Place, number>,
  rows: list(RINGS, () => ({ x: 0, y: 0, turn: 0, h: 0, there: 0 })),
  wedge: 0,
  globe: { x: 0, y: 0, r: 0 },
  rings: { x: 0, y: 0, w: 0, h: 0 },
  crank: { x: 0, y: 0 },
  front: { x: 0, y: 0, w: 0, h: 0 },
  prints: list(2, slab),
  sheets: list(promptKeys.length, slab),
  sheetOnTop: 0,
  older: list(olderRuns.length, () => ({ ...slab(), near: 0, small: { w: 0, h: 0 }, large: { w: 0, h: 0 } })),
  olderOnTop: -1,
  piles: list(2, () => ({ title: { x: 0, y: 0 }, end: { x: 0, y: 0 } })),
  pitch: 0,
  part: 0,
  lap: 0,
  photo: 0,
  zone: 0,
  crown: 0,
  spin: { turn: 0, tilt: 0 },
  light: { around: 0, height: 0, shadow: { x: 0, y: 0 } }
});

/** Box around points of the page. */
export function boxAround(points: { x: number; y: number }[], out: Rect) {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  out.x = Math.min(...xs);
  out.y = Math.min(...ys);
  out.w = Math.max(...xs) - out.x;
  out.h = Math.max(...ys) - out.y;
}

const CORNERS = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
const [corner, right, up] = [new Vector3(), new Vector3(), new Vector3()];
/** A paper of the studio as the page sees it. Exact for one that faces the camera; close enough for one that lies on
 *  the table under it. Size in units of the object. */
export function writeSlab(camera: Camera, object: Object3D, width: number, height: number, there: number, out: Slab) {
  right.setFromMatrixColumn(object.matrixWorld, 0).multiplyScalar(width / 2);
  up.setFromMatrixColumn(object.matrixWorld, 1).multiplyScalar(height / 2);
  const end = (x: number, y: number) => camera.project(corner.setFromMatrixPosition(object.matrixWorld).addScaledVector(right, x).addScaledVector(up, y));
  const [middle, east, west, north, south] = [end(0, 0), end(1, 0), end(-1, 0), end(0, 1), end(0, -1)];
  out.x = middle.x;
  out.y = middle.y;
  out.w = Math.hypot(east.x - west.x, east.y - west.y);
  out.h = Math.hypot(north.x - south.x, north.y - south.y);
  out.turn = Math.atan2(east.y - west.y, east.x - west.x);
  CORNERS.forEach(([x, y], i) => {
    const seen = end(x, y);
    out.corners[2 * i] = seen.x;
    out.corners[2 * i + 1] = seen.y;
  });
  out.there = there;
}

/** Says where every shared piece is on the page. The same object every frame; the places add what is theirs. */
export function createReport(camera: Camera, lamp: Lamp, model: Model, frame: Frame) {
  const point = new Vector3();
  const way = new Vector3();

  return {
    write(pose: Pose) {
      const middle = camera.project(model.globe.getWorldPosition(point));
      const eye = camera.lens.position;
      const depth = way.copy(eye).sub(point).dot(camera.back);
      frame.globe.x = middle.x;
      frame.globe.y = middle.y;
      // The outline of a ball is a little larger than its radius at that distance.
      frame.globe.r = camera.focal / Math.sqrt(Math.max(0.1, depth * depth - 1));

      frame.wedge = frontWedge(pose.globe);

      const last = RINGS - 1;
      const [, outer] = ringEdges(pose, last);
      boxAround(
        list(AROUND, () => 0).map((_, k) => camera.project(ringPoint(pose, outer, (k / AROUND) * Math.PI * 2, pose.rings[last].height, point))),
        frame.rings
      );

      const { arm, gripLow, gripHigh } = CRANK;
      Object.assign(frame.crank, camera.project(point.set(CRANK.x + arm * Math.cos(pose.crank), (gripLow + gripHigh) / 2, CRANK.z + arm * Math.sin(pose.crank))));

      frame.lap = mod(pose.lap, PHOTOS);
      frame.photo = mod(Math.round(pose.lap), PHOTOS);
      frame.zone = Math.floor(frame.photo / (PHOTOS / 4));

      const light = lamp.way();
      frame.light.around = Math.atan2(light.x, light.z) / RAD;
      frame.light.height = Math.asin(light.y) / RAD;
      const [x, y] = [-light.dot(camera.right), light.dot(camera.up)];
      const long = Math.hypot(x, y) || 1;
      frame.light.shadow.x = x / long;
      frame.light.shadow.y = y / long;
    }
  };
}
