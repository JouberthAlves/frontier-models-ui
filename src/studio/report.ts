import { Vector3, type Object3D } from 'three';
import { mod, RAD } from '../lib/math';
import type { Camera } from './camera';
import type { Lamp } from './lamp';
import { AXIS, axisOf, BASE, baseRadius, CRANK, DRAWER, FLOOR, PHOTOS, RINGS } from './measures';
import type { Model } from './model';
import { frontWedge, type Pose } from './pose';
import { ringEdges, ringPoint } from './rings';
import type { Frame, Rect, Slab } from './types';

const AROUND = 48;
/** Corners of the box that the base, a low cone, fits in as it is seen. */
const SIDES = Array.from({ length: 12 }, (_, k) => (k / 12) * Math.PI * 2);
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
        Array.from({ length: AROUND }, (_, k) => camera.project(ringPoint(pose, outer, (k / AROUND) * Math.PI * 2, pose.rings[last].height, point))),
        frame.rings
      );

      const { arm, gripLow, gripHigh } = CRANK;
      Object.assign(frame.crank, camera.project(point.set(CRANK.x + arm * Math.cos(pose.crank), (gripLow + gripHigh) / 2, CRANK.z + arm * Math.sin(pose.crank))));

      const around = (radius: number, y: number) => SIDES.map(angle => camera.project(point.set(radius * Math.sin(angle), y, radius * Math.cos(angle))));
      boxAround([...around(BASE.bottomRadius, FLOOR), ...around(BASE.topRadius, BASE.top)], frame.base);
      Object.assign(frame.axis, camera.project(model.globe.getWorldPosition(point).addScaledVector(axisOf(pose.lean), Math.max(1, AXIS.half * pose.axis))));
      const low = (DRAWER.low + DRAWER.high) / 2;
      Object.assign(frame.drawer, camera.project(point.set(0, low, baseRadius(low) + pose.drawer * DRAWER.travel)));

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
