import { curveY } from './band';
import type { Core } from './core';
import { focalOf } from './framing';
import { NARROW, PHOTOS, RIM, TRACK_ASPECT } from './geometry';
import { mod, RAD } from './math';
import { authorInFront } from './rig';
import type { Stage } from './stage';
import type { Frame, Tip } from './types';

/** Last place of the pointer on the canvas, for the label that follows it. */
export interface Pointer {
  x: number;
  y: number;
  touch: boolean;
  over: boolean;
}

/** Works out where the HTML goes on this frame. Always the same object, so nothing is allocated. */
export function createPlacement(core: Core, pointer: Pointer) {
  const { rig, rows, spin } = core;
  const tip: Tip = { kind: 'game', index: 0, x: 0, y: 0, touch: false };
  const frame: Frame = {
    rows: rows.map(() => ({ x: 0, y: 0, h: 0, top: 0 })),
    frontX: 0,
    planet: { x: 0, y: 0, size: 0, alpha: 0 },
    spin: { r: 0, turn: 0, tilt: 0 },
    globe: { x: 0, y: 0, r: 0 },
    rings: { x: 0, y: 0, w: 0, h: 0 },
    track: { x: 0, y: 0, w: 0, alpha: 0 },
    lap: 0, photo: 0, zone: 0, tip: null
  };

  function say(kind: Tip['kind'], index: number): Tip {
    tip.kind = kind;
    tip.index = index;
    tip.x = pointer.x;
    tip.y = pointer.y;
    tip.touch = pointer.touch;
    return tip;
  }

  function tipNow(): Tip | null {
    const { hand, view, layout } = core;
    const target = hand?.target ?? (pointer.over ? core.hover : null);
    const dragged = hand?.moved ?? false;
    switch (target?.kind) {
      case 'wedge':
        return say('author', dragged ? authorInFront(rig) : target.index);
      case 'planet':
        return hand && !hand.axis || view.place === 'author' ? null : say(dragged ? 'author' : 'planet', authorInFront(rig));
      case 'circuit':
        return say('game', target.index);
      case 'ring':
      case 'row':
        if (dragged) return hand?.axis === rig.scene ? null : say('zone', frame.zone);
        // Near the label of the row the name is already written.
        return target.kind === 'row' && pointer.x < 320 && layout.width >= NARROW ? null : say('game', target.index);
      default:
        return null;
    }
  }

  return (stage: Stage | null): Frame => {
    const { shot, layout, view } = core;
    const narrow = layout.width < NARROW;
    const x = narrow ? 12 : 40;
    // Without the dome the rows are flat strips.
    const bend = (y: number, at: number) => (stage ? curveY(y, at, layout.width, shot) : y);
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const label = frame.rows[i];
      const middle = narrow && row.h > 70 ? row.y + 24 : row.h > 130 ? row.y + 28 : row.y + row.h / 2;
      label.x = x;
      label.y = bend(middle, x);
      label.h = bend(row.y + row.h, x) - bend(row.y, x);
      label.top = bend(row.y, shot.frontX);
    }
    frame.frontX = shot.frontX;
    frame.planet.x = shot.planetX;
    frame.planet.y = shot.planetY;
    frame.planet.size = shot.planetSize;
    frame.planet.alpha = shot.planetAlpha;
    frame.spin.r = stage && view.place === 'author' ? shot.planetSize / 2 : 0;
    frame.spin.turn = mod(Math.round(spin.turn.x / RAD) + 179, 360) - 179;
    frame.spin.tilt = Math.round(spin.tilt.x / RAD);
    frame.globe.r = 0;
    if (stage) {
      const { globe } = stage;
      const half = (RIM * focalOf(layout.height)) / globe.depth;
      frame.globe.x = globe.x;
      frame.globe.y = globe.y;
      // Below the stage there is nothing to hold.
      frame.globe.r = globe.y - globe.r < layout.height - layout.console ? globe.r : 0;
      // It stays inside the stage: a focused handle past an edge would scroll the page.
      const left = Math.max(0, globe.x - half);
      const top = globe.y - 0.34 * half;
      frame.rings.x = left;
      frame.rings.y = top;
      frame.rings.w = Math.min(layout.width, globe.x + half) - left;
      frame.rings.h = Math.max(1, Math.min(top + 0.68 * half, layout.height - layout.console) - top);
    }
    frame.track.x = shot.trackX - shot.trackW / 2;
    frame.track.y = shot.trackY - shot.trackW / TRACK_ASPECT / 2 - (1 - shot.trackAlpha) * 40;
    frame.track.w = shot.trackW;
    frame.track.alpha = shot.trackAlpha;
    frame.lap = rig.trail[view.game];
    frame.photo = mod(Math.round(rig.lap.x), PHOTOS);
    frame.zone = Math.floor((frame.photo * 4) / PHOTOS);
    frame.tip = tipNow();
    return frame;
  };
}
