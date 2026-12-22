import { clamp, mix, RAD, settle, spring, stepSpring, TAU } from './math';

/** Tilt from the photo, at most, and where it starts to get heavy. */
const LIMIT = 65 * RAD;
const SOFT = 15 * RAD;
/** Of the throw: per second, and rad/s. */
const FRICTION = 3;
const FASTEST = 6;
const STOPPED = 0.01;
/** Closer than this to the pose of the photo nobody sees the difference. */
const HOME = 0.003;
/** The planet nudges by itself once per session: how far, and for how many seconds. */
const NUDGE = 10 * RAD;
const NUDGE_TIME = 1.2;
const TURNED = 'fm-turned';

/** Moves a tilt. Outwards it gets heavier near the limit, which it never passes; back, it follows. */
function lean(tilt: number, by: number): number {
  if (!by) return tilt;
  const out = Math.sign(by);
  let from = tilt * out;
  const free = clamp(LIMIT - SOFT - from, 0, by * out);
  from += free;
  return out * (LIMIT - (LIMIT - from) * Math.exp((free - by * out) / SOFT));
}

/** How far the open planet is turned from its photo: `turn` to the right, `tilt` with the north to the viewer, in radians. */
export function createSpin() {
  const near = (angle: number) => Math.abs(Math.sin(angle / 2)) < HOME / 2;
  const turn = spring(0, 11);
  const tilt = spring(0, 11);
  let mode: 'rest' | 'held' | 'thrown' | 'sent' | 'nudged' = 'rest';
  let nudged = 0;
  let hinted = false;

  function known(): boolean {
    if (hinted) return true;
    hinted = true;
    try {
      if (window.sessionStorage.getItem(TURNED) !== null) return true;
      window.sessionStorage.setItem(TURNED, '1');
    } catch {
      /* storage blocked: it nudges again on the next visit */
    }
    return false;
  }

  function rest() {
    mode = 'rest';
    turn.x -= TAU * Math.round(turn.x / TAU);
    if (near(turn.x) && near(tilt.x)) turn.x = tilt.x = 0;
    turn.target = turn.x;
    tilt.target = tilt.x;
    turn.v = tilt.v = 0;
  }

  function set(toTurn: number, toTilt: number) {
    turn.x = toTurn;
    tilt.x = toTilt;
    rest();
  }

  return {
    turn,
    tilt,
    /** Written by the planet: px that the middle of the disc moves per radian, and whether it can already turn. */
    grip: 1,
    ready: false,
    set,
    /** In the pose of the photo, to stay: a planet that is moving past it is not. */
    get home() {
      return mode !== 'held' && mode !== 'thrown' && [turn.x, turn.target, tilt.x, tilt.target].every(near);
    },
    /** The hand moved by some px. The point that was taken follows it. */
    drag(dx: number, dy: number, seconds: number) {
      if (mode !== 'held') turn.v = tilt.v = 0;
      mode = 'held';
      known();
      const across = dx / this.grip;
      const down = dy / this.grip;
      turn.x += across;
      tilt.x = lean(tilt.x, down);
      turn.v = mix(turn.v, across / seconds, 0.35);
      tilt.v = mix(tilt.v, down / seconds, 0.35);
    },
    /** A hand on a planet that still turns, thrown or sent by the arrows, stops it. */
    hold() {
      if (mode === 'thrown' || mode === 'sent') rest();
    },
    /** The hand let go. `thrown`: it was still moving. */
    release(thrown: boolean) {
      if (mode !== 'held') return;
      if (!thrown) return rest();
      const over = Math.max(1, Math.hypot(turn.v, tilt.v) / FASTEST);
      turn.v /= over;
      tilt.v /= over;
      mode = 'thrown';
    },
    /** Arrow keys: some more degrees from where it is going. */
    send(degrees: number, up: number) {
      if (mode === 'held') return;
      const cut = mode === 'nudged';
      if (mode !== 'sent') rest();
      if (cut) turn.target = 0;
      mode = 'sent';
      known();
      turn.target += degrees * RAD;
      tilt.target = clamp(tilt.target + up * RAD, -LIMIT, LIMIT);
    },
    /** Back to the photo, by the shortest way. */
    sendHome() {
      if (mode === 'held') return;
      rest();
      mode = 'sent';
      turn.target = tilt.target = 0;
    },
    /** Shows, once per session, that the planet turns. */
    nudge() {
      if (hinted || mode !== 'rest' || known()) return;
      mode = 'nudged';
      nudged = 0;
    },
    /** Advances whatever the hand is not holding and says whether it still moves. */
    step(dt: number, calm: boolean): boolean {
      if (mode === 'rest' || mode === 'held') return false;
      if (mode === 'thrown') {
        const left = Math.exp(-FRICTION * dt);
        const way = (1 - left) / FRICTION;
        turn.x += turn.v * way;
        tilt.x = lean(tilt.x, tilt.v * way);
        turn.v *= left;
        tilt.v *= left;
        if (Math.hypot(turn.v, tilt.v) < STOPPED) rest();
      } else if (mode === 'nudged') {
        nudged += dt / NUDGE_TIME;
        turn.x = NUDGE * Math.sin(Math.PI * Math.min(1, nudged)) ** 2;
        if (nudged >= 1) rest();
      } else if (calm) {
        settle(turn);
        settle(tilt);
        rest();
      } else {
        const turning = stepSpring(turn, dt);
        if (!stepSpring(tilt, dt) && !turning) rest();
      }
      return true;
    }
  };
}
export type Spin = ReturnType<typeof createSpin>;
