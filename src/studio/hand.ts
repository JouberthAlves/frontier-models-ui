import { TAU } from '../lib/math';
import type { Camera } from './camera';
import type { Lamp, LightUniforms } from './lamp';
import { PHOTO } from './measures';
import type { Pick } from './pick';
import type { Pose } from './pose';
import { hinge } from './rings';
import type { Rig } from './rig';
import type { Piece, Target } from './types';

/** A piece in the hand, from the moment the pointer went far enough to be a drag. */
export interface Grip {
  piece: Piece;
  /** The pointer is at this px of the page. */
  move(x: number, y: number): void;
  /** Let go: the piece runs on for a moment. */
  drop(): void;
}

interface HandOptions {
  camera: Camera;
  lamp: Lamp;
  light: LightUniforms;
  rig: Rig;
  pick: Pick;
  pose: Pose;
}

/** The usual way to hold each shared piece. The pointer went down at `x0`, `y0`. */
export function createHand({ camera, lamp, light, rig, pick, pose }: HandOptions) {
  /** Adds up an angle that may go around more than once. */
  function counter(first: number) {
    let last = first;
    let turned = 0;
    return (angle: number) => {
      const by = angle - last - TAU * Math.round((angle - last) / TAU);
      last = angle;
      turned += by;
      return { by, turned };
    };
  }

  function globe(x0: number, y0: number): Grip {
    const start = rig.globe.x;
    rig.hold(rig.globe);
    return {
      piece: 'globe',
      move(x, y) {
        // Only what goes across the axis, as it stands on the screen, turns the globe.
        const axis = light.uAxis.value;
        const [sideways, upright] = [axis.dot(camera.right), axis.dot(camera.up)];
        const across = ((x - x0) * upright + (y - y0) * sideways) / (Math.hypot(sideways, upright) || 1);
        rig.globe.target = start + (across * camera.distance) / camera.focal;
      },
      drop: () => rig.release(rig.globe)
    };
  }

  function rings(x0: number, y0: number, ring: number): Grip {
    const start = rig.lap.x;
    const place = pose.rings[ring];
    // Photos that stand go to the side with the pointer; lying ones go around the axis with it.
    const stands = place.stand > 0.5;
    const radius = hinge(ring, place);
    const add = counter(pick.onRings(x0, y0).angle);
    rig.hold(rig.lap);
    return {
      piece: 'rings',
      move(x, y) {
        if (stands) {
          rig.lap.target = start - ((x - x0) * (camera.distance - radius)) / camera.focal / radius / PHOTO;
          return;
        }
        const { t, angle } = pick.onRings(x, y);
        if (t > 0) rig.lap.target = start - add(angle).turned / PHOTO;
      },
      drop: () => rig.release(rig.lap)
    };
  }

  function crank(x0: number, y0: number): Grip {
    const add = counter(pick.onCrank(x0, y0));
    rig.crankSpeed('held');
    rig.hold(rig.crank);
    return {
      piece: 'crank',
      move: (x, y) => rig.turnCrank(add(pick.onCrank(x, y)).by),
      drop() {
        rig.crankSpeed('loose');
        for (const spring of [rig.crank, rig.lap, rig.globe]) rig.release(spring);
      }
    };
  }

  function sun(x0: number, y0: number): Grip {
    const start = { around: lamp.around.x, height: lamp.height.x };
    lamp.around.speed = lamp.height.speed = 11;
    rig.hold(null);
    return {
      piece: 'light',
      move(x, y) {
        const unit = camera.distance / camera.focal;
        const { back, right } = camera;
        const flat = Math.hypot(back.x, back.z) || 1;
        const [across, near] = [(x - x0) * unit, ((y - y0) * unit) / Math.max(0.35, back.y)];
        lamp.carry(start, right.x * across + (back.x / flat) * near, right.z * across + (back.z / flat) * near);
      },
      drop() {}
    };
  }

  return (target: Target, x: number, y: number): Grip => {
    if (target.kind === 'wedge') return globe(x, y);
    if (target.kind === 'ring') return rings(x, y, target.index);
    if (target.kind === 'crank') return crank(x, y);
    return sun(x, y);
  };
}
export type Hand = ReturnType<typeof createHand>;
