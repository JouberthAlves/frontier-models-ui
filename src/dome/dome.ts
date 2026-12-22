import { racingArena } from '../data/archive';
import { arenaTracks } from '../data/tracks';
import { forced3d, hasGpu } from '../lib/gpu';
import { isTouchDevice, reducedMotion } from '../lib/motion';
import { layRows } from './band';
import type { Core } from './core';
import { copyShot, createShot, frameShot, mixShots } from './framing';
import { AUTHORS, GAMES, PHOTOS } from './geometry';
import { createInput } from './input';
import { fractionAt, photoAt } from './lap';
import { clamp, easeInOut, mod } from './math';
import { createPlacement } from './placement';
import { aimRig, createRig, settleRig, stepRig } from './rig';
import { createSpin } from './spin';
import type { Stage } from './stage';
import type { Anchor, ArchiveLayout, DomeEvent, EntryPose, Frame, Layout, Target, View } from './types';

const IDLE = 8000;
/** Alone, the rings turn one whole lap for nobody. Then the room rests and nothing is drawn. */
const DRIFT = 120000;
/** Photos per second of that slow turn. */
const DRIFT_SPEED = PHOTOS / (DRIFT / 1000);
const AUTHOR_EVERY = 7;
/** What only the visitor changes. The author also changes alone, in the idle drift. */
const CHOICES = ['place', 'game', 'other', 'body', 'scene', 'prompt', 'firstRow'] as const;
const PHOTOS_PER_ZONE = PHOTOS / 4;
const SLOW_FRAME = 120;
const SLOW_LIMIT = 5;
/** 30 frames per second, with some slack for the clock of the screen: touch screens, and the slow turn. */
const CALM_FRAME = 30;
/** ms to follow a title or a list that changed height. */
const LAYOUT_ONLY = 350;

interface DomeOptions {
  canvas: HTMLCanvasElement;
  view: View;
  layout: Layout;
  onEvent: (event: DomeEvent) => void;
  /** Called on every frame that draws. Write to refs: nothing here should re-render the interface. */
  onFrame: (frame: Frame) => void;
}

/** The planetarium: springs, hand, camera and the frame loop. The 3D room is loaded apart, by `load`;
 *  without it (no GPU, lost context) everything else keeps working, so the still room uses the same frames,
 *  already settled: nothing travels there. */
export function createDome({ canvas, view, layout, onEvent, onFrame }: DomeOptions) {
  const touchScreen = isTouchDevice();
  const calm = window.matchMedia(reducedMotion);
  const rig = createRig();
  rig.globe.x = rig.globe.target = view.author;
  rig.lead = view.game;
  const spin = createSpin();
  const core: Core = {
    view, layout, rig, spin, shot: createShot(),
    rows: Array.from({ length: GAMES + 1 }, () => ({ y: 0, h: 0, w: 1, crop: 1 })),
    hand: null, hover: null, archive: null, pose: null, stirred: false, calm: calm.matches
  };

  let stage: Stage | null = null;
  let live = false;
  /** The 3D room draws when it is ready, has its context and keeps the pace. */
  let ready = false;
  let contextLost = false;
  let tooSlow = false;
  let disposed = false;
  let sharpest = touchScreen ? 1 : 1.5;

  /* ---------- framing ---------- */
  const from = createShot();
  const to = createShot();
  const travel = { time: 1, ms: 1, arc: 0 };
  let anchor: Anchor = {};
  let cameraWaited = false;

  function aimShot() {
    const plate = core.archive?.plates.find(item => item.kind === 'author' && item.index === core.view.author);
    anchor = frameShot(to, core.view, core.layout, plate ?? null);
  }
  function travelTo(ms: number) {
    aimShot();
    // With a piece in the hand the camera waits: only the projection changes. It travels on release.
    if (core.hand) {
      const { camY, camZ, pitch } = core.shot;
      Object.assign(to, { camY, camZ, pitch });
      cameraWaited = true;
    }
    if (!ms || core.calm || !live) {
      copyShot(core.shot, to);
      travel.time = travel.ms = 1;
    } else {
      copyShot(from, core.shot);
      travel.time = 0;
      travel.ms = ms;
      travel.arc = Math.min(0.3, (Math.abs(from.camZ - to.camZ) + 2 * Math.abs(from.pitch - to.pitch)) * 0.16);
    }
    wake();
  }

  function stepTravel(dt: number): boolean {
    if (travel.time >= travel.ms) return false;
    travel.time = Math.min(travel.ms, travel.time + dt * 1000);
    const t = travel.time / travel.ms;
    mixShots(core.shot, from, to, easeInOut(t));
    core.shot.camY += Math.sin(Math.PI * t) * travel.arc;
    return true;
  }

  const section = ({ place }: View) => (place === 'race' ? 'racing' : place === 'author' ? 'orbitarium' : place);
  /** How long the change takes, or null when the framing stays. */
  function travelTime(was: View, now: View, before: Layout, after: Layout): number | null {
    if (before.width !== after.width || before.height !== after.height) return 0;
    if (was.place !== now.place) return section(was) === section(now) ? 700 : 950;
    if (was.other !== now.other || (now.place === 'race' && was.game !== now.game)) return 700;
    if (was.firstRow !== now.firstRow || was.prompt !== now.prompt || (was.scene === null) !== (now.scene === null)) return 500;
    const { prompt: a } = before;
    const { prompt: b } = after;
    const same = before.header === after.header && before.console === after.console && before.actions === after.actions && before.authors === after.authors && a.x === b.x && a.w === b.w && a.h === b.h;
    return same ? null : LAYOUT_ONLY;
  }

  /* ---------- 3D room ---------- */
  function checkLive() {
    const on = ready && !contextLost && !tooSlow;
    if (live === on) return;
    live = on;
    last = slow = 0;
    if (!live) travelTo(0);
    onEvent({ type: 'live', on });
    wake();
  }
  let screenDpr = 0;
  function resize() {
    screenDpr = window.devicePixelRatio || 1;
    stage?.resize(core.layout.width, core.layout.height, Math.min(screenDpr, sharpest));
  }
  const lost = (event: Event) => {
    event.preventDefault();
    contextLost = true;
    checkLive();
  };
  const restored = () => {
    contextLost = false;
    checkLive();
  };

  /* ---------- frame ---------- */
  let request = 0;
  let last = 0;
  let slow = 0;
  let touchedAt = -Infinity;
  let stirredAt = -Infinity;
  let alarm = 0;
  let drifting = false;
  let alone = 0;
  let zone = -1;
  let follow: (() => number) | null = null;

  function wake() {
    if (!request && !document.hidden && !disposed) request = requestAnimationFrame(tick);
  }
  function visibility() {
    last = 0;
    if (!document.hidden) touched();
  }

  /** The pointer passed, or a control answered: the room lives a little longer. */
  function stir() {
    stirredAt = performance.now();
    wake();
  }

  // Any touch stops the slow turn on the closest photo: call it before giving the rings somewhere to go. It comes
  // back by itself after 8 s.
  function touched() {
    stopDrift();
    touchedAt = performance.now();
    window.clearTimeout(alarm);
    alarm = window.setTimeout(wake, IDLE + 50);
    stir();
  }

  const entering = () => (core.pose?.drop ?? 1) < 1;
  function drifts(now: number) {
    if (entering()) return !core.calm;
    const { place } = core.view;
    const { hover } = core;
    return live && !core.calm && !core.hand && !follow && now - touchedAt > IDLE && now - stirredAt < DRIFT && (place === 'home' || place === 'racing' || place === 'orbitarium') && hover?.kind !== 'row' && hover?.kind !== 'ring';
  }
  function drift(dt: number) {
    drifting = true;
    rig.lap.x += dt * DRIFT_SPEED;
    rig.lap.target = rig.lap.x;
    rig.lap.v = 0;
    // Alone at the start, the room changes planet now and then: it shows what the globe does.
    if (core.view.place !== 'home' || core.hover || core.pose) return;
    alone += dt;
    if (alone > AUTHOR_EVERY) {
      alone = 0;
      rig.globe.target = Math.round(rig.globe.target) + 1;
    }
  }

  function stopDrift() {
    if (!drifting) return;
    drifting = false;
    alone = 0;
    rig.lap.target = Math.round(rig.lap.x);
  }

  // Five slow frames in a row lower the resolution, five more close the 3D room.
  function watch(elapsed: number) {
    slow = elapsed > SLOW_FRAME ? slow + 1 : 0;
    if (slow < SLOW_LIMIT || forced3d) return;
    slow = 0;
    if (sharpest > 1) {
      sharpest = 1;
      resize();
    } else {
      tooSlow = true;
      checkLive();
    }
  }

  function tick(now: number) {
    request = 0;
    const elapsed = last ? now - last : 16;
    const lazy = touchScreen ? !core.hand : drifting && !entering() && now - stirredAt > IDLE;
    if (lazy && last && elapsed < CALM_FRAME) return wake();
    if (live && last) watch(elapsed);
    last = now;
    const dt = Math.min(0.05, elapsed / 1000);

    let moving = stepTravel(dt);
    input.hold();
    if (live && spin.ready && !moving && !core.pose && !core.hand && !core.calm) spin.nudge();
    if (spin.step(dt, core.calm)) moving = true;
    if (follow && !core.hand) {
      const ahead = photoAt(arenaTracks[core.view.game].u, follow()) - rig.lap.x;
      rig.lap.target = rig.lap.x + mod(ahead + PHOTOS / 2, PHOTOS) - PHOTOS / 2;
      moving = true;
    }
    if (drifts(now)) {
      drift(dt);
      moving = true;
    } else stopDrift();
    aimRig(rig, core.view, core.hover, core.hand?.target.kind === 'ring' ? -0.035 * core.hand.side : 0);
    if (stepRig(rig, dt, core.hand?.axis ?? null, core.calm || !live)) moving = true;
    report();

    layRows(core.rows, core.shot, rig.grow);
    core.stirred = now - stirredAt < IDLE;
    if (live && stage?.draw(core, dt)) moving = true;
    if (moving) input.pointAgain();
    onFrame(placement(live ? stage : null));
    if (moving) wake();
    else last = 0;
  }

  /** While a lap is being heard, turning the rings takes the sound to that stretch. */
  function seek() {
    if (!follow) return;
    const { u } = arenaTracks[core.view.game];
    const heard = Math.round(photoAt(u, follow()));
    if (mod(rig.lap.target - heard, PHOTOS)) onEvent({ type: 'seek', fraction: fractionAt(u, rig.lap.target) });
  }

  /** Tells the interface which author and which zone the hand, or the drift, chose. */
  let toldAuthor = view.author;
  function report() {
    const author = mod(Math.round(rig.globe.target), AUTHORS);
    if (author !== toldAuthor) onEvent({ type: 'author', author: (toldAuthor = author) });
    const now = Math.floor(mod(Math.round(rig.lap.x), PHOTOS) / PHOTOS_PER_ZONE);
    if (now !== zone) onEvent({ type: 'zone', zone: (zone = now) });
  }

  /* ---------- life ---------- */
  const input = createInput({
    canvas, core, wake: stir,
    stage: () => (live && !entering() ? stage : null),
    emit: onEvent,
    touch: touched,
    released(axis) {
      if (axis === rig.lap) seek();
      if (!cameraWaited) return;
      cameraWaited = false;
      travelTo(800);
    }
  });
  const placement = createPlacement(core, input.pointer);
  const calmChanged = () => {
    core.calm = calm.matches;
    wake();
  };
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restored);
  document.addEventListener('visibilitychange', visibility);
  calm.addEventListener('change', calmChanged);
  aimRig(rig, view, null, 0);
  settleRig(rig);
  travelTo(0);

  return {
    /** The 3D room is drawing. False: the still room. */
    get live() {
      return live;
    },
    /** Brings the 3D room in: chunk, first pictures on the GPU, shaders. False: the still room stays. */
    async load(pictures: Promise<unknown>): Promise<boolean> {
      if (!hasGpu()) return false;
      try {
        const { createStage } = await import('./stage');
        if (disposed) return false;
        stage = createStage(canvas, wake);
        resize();
        await pictures;
        await stage.warmUp();
      } catch {
        stage = null;
        return false;
      }
      if (disposed) return false;
      ready = true;
      checkLive();
      return live;
    },
    /** New state or new sizes. Returns where the floating HTML block of the place goes. */
    update(next: View, sizes: Layout): Anchor {
      const { view: was, layout: before } = core;
      core.view = next;
      core.layout = sizes;
      if (before.width !== sizes.width || before.height !== sizes.height || screenDpr !== window.devicePixelRatio) resize();
      if (next.author !== toldAuthor) {
        toldAuthor = next.author;
        input.turnGlobeTo(next.author);
        touched();
      }
      if (next.game !== was.game) rig.lead = next.game;
      if (next.scene !== null && (next.scene !== was.scene || next.game !== was.game)) {
        rig.scene.target = Math.max(0, racingArena[next.game].scenes?.findIndex(scene => scene.n === next.scene) ?? 0);
        // To a far scene only the last step is travelled: the ones between would not have arrived.
        const step = was.scene === null || next.game !== was.game ? 0 : clamp(rig.scene.target - rig.scene.x, -1, 1);
        rig.scene.x = rig.scene.target - step;
      }
      const chosen = CHOICES.some(key => was[key] !== next[key]);
      if (chosen) touched();
      if (!core.hand && was.place !== next.place) core.hover = null;
      const ms = travelTime(was, next, before, sizes);
      if (ms === LAYOUT_ONLY && travel.time < travel.ms) aimShot(); // same trip, new destination
      else if (ms !== null) {
        travelTo(ms);
        // Reduced motion: no travel, the new framing comes in as a fade.
        if (core.calm && chosen) canvas.animate({ opacity: [0, 1] }, 240);
      }
      wake();
      return anchor;
    },
    /** Pictures of the archive, where the HTML put them. Send again on scroll. */
    setArchive(archive: ArchiveLayout) {
      core.archive = archive;
      if (core.view.place === 'archive') aimShot();
      wake();
    },
    /** An HTML control stands for a piece: lift or light it. Null when it loses the pointer or the focus. */
    point(target: Target | null) {
      core.hover = target;
      stir();
    },
    /** Turns the rings by a number of photos (arrow keys). */
    turnRings(photos: number) {
      touched();
      rig.lap.target = Math.round(rig.lap.target) + photos;
      seek();
    },
    /** Turns the open planet by some degrees, to the right and with its north to the viewer (arrow keys). Nothing: back to its photo. */
    turnPlanet(turn?: number, tilt = 0) {
      if (turn === undefined) spin.sendHome();
      else spin.send(turn, tilt);
      touched();
    },
    turnToZone(next: number) {
      const middle = (next + 0.5) * PHOTOS_PER_ZONE;
      touched();
      rig.lap.target = Math.round(rig.lap.target + mod(middle - Math.round(rig.lap.target) + PHOTOS / 2, PHOTOS) - PHOTOS / 2);
      seek();
    },
    /** Ties the rings to a lap being heard: `fraction` gives its position, 0 to 1. Null lets go. */
    followLap(fraction: (() => number) | null) {
      follow = fraction;
      if (!fraction) rig.lap.target = Math.round(rig.lap.x);
      wake();
    },
    /** Light and camera of the entry. Null when it is over: before the camera arrived, the lit room fades in. */
    enter(pose: EntryPose | null) {
      const descending = entering();
      core.pose = pose;
      if (descending && !pose) canvas.animate({ opacity: [0, 1] }, { duration: 350, easing: 'ease-out' });
      // The 8 s of the slow turn count from the arrival, and again from the end of the lights.
      if (!entering() && (descending || !pose)) touched();
      else wake();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(request);
      window.clearTimeout(alarm);
      input.dispose();
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
      document.removeEventListener('visibilitychange', visibility);
      calm.removeEventListener('change', calmChanged);
      stage?.dispose();
    }
  };
}
export type Dome = ReturnType<typeof createDome>;
