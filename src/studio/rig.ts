import { clamp01, mod, settle, spring, stepSpring, type Spring } from '../lib/math';
import { CRANK, LEAN, PHOTOS, RINGS, WEDGE } from './measures';
import { turnTo, type Pose } from './model';
import type { Section, Target, View } from './types';

/** Speeds of the springs: in the hand a piece drags behind a little, let go it runs on for about a second. */
const HELD = 15;
const LOOSE = 4.2;
const SENT = 5.5;

/** The model at rest turns very slowly: the globe once in 2 minutes, the rings the other way once in 4. */
const IDLE = { after: 6, during: 120, ramp: 2, globe: (Math.PI * 2) / 120, lap: PHOTOS / 240 };
/** Photos a second while the menu points at the racing games. */
const WHIRL = 1.5;
/** One turn of the crank: photos of the rings, and radians of the globe the other way. */
const GEAR = { lap: PHOTOS / 5, globe: Math.PI / 6 };

const ANSWER = { lift: 0.075, raise: 0.1, drawer: 0.2, point: { ring: 0.03, drawer: 0.05 } };

/** What moves in the model, all of it on critically damped springs: nothing bounces, and nothing stops short. */
export function createRig(reduced: () => boolean) {
  const globe = spring(0, SENT);
  const lap = spring(0, SENT);
  const crank = spring(CRANK.rest, SENT);
  const lift = spring(0, 7);
  const drawer = spring(0, 7);
  const whirl = spring(0, 3);
  const raise = spring(0, 4);
  const grip = { crank: spring(0, 12), drawer: spring(0, 12) };
  const raised = Array.from({ length: RINGS }, () => spring(0, 11));
  const springs = [globe, lap, crank, lift, drawer, whirl, raise, grip.crank, grip.drawer, ...raised];
  const pose: Pose = { lean: LEAN, globe: 0, lap: 0, crank: 0, lift: 0, raised: Array<number>(RINGS).fill(0), drawer: 0 };

  let hint: Section | null = null;
  let pointed: Target | null = null;
  let quiet = 0;
  let held = false;

  /** Moves a spring and its target together: a drift, not a push. */
  const carry = (s: Spring, by: number) => {
    s.x += by;
    s.target += by;
  };
  const send = (s: Spring, target: number) => {
    s.speed = SENT;
    s.target = target;
  };
  function answer() {
    const ring = pointed?.kind === 'ring' ? pointed.index : -1;
    const overDrawer = pointed?.kind === 'drawer';
    raised.forEach((s, i) => {
      s.target = i === ring ? ANSWER.point.ring : 0;
    });
    grip.crank.target = pointed?.kind === 'crank' ? 1 : 0;
    grip.drawer.target = overDrawer ? 1 : 0;
    lift.target = hint === 'racing' ? ANSWER.lift : 0;
    whirl.target = hint === 'racing' && !reduced() ? 1 : 0;
    raise.target = hint === 'archive' ? ANSWER.raise : 0;
    drawer.target = hint === 'prompts' ? ANSWER.drawer : overDrawer ? ANSWER.point.drawer : 0;
  }

  const rig = {
    globe,
    lap,
    crank,
    pose,
    /** Radians the camera goes up while the menu points at the archive. */
    raise,
    grip,
    /** Seconds since the last touch: the page and the hand reset it. */
    touch() {
      quiet = 0;
    },
    /** The hand is on a piece: no drift under it. */
    hold(s: Spring | null) {
      held = s !== null;
      if (s) s.speed = HELD;
      quiet = 0;
    },
    /** Lets go: the piece keeps the speed it had and slows down by itself. */
    release(s: Spring) {
      held = false;
      s.speed = LOOSE;
      s.target = reduced() ? s.x : s.x + (2 * s.v) / LOOSE;
    },
    /** Shortest way to have a wedge in front. */
    face(wedge: number) {
      const turn = turnTo(wedge);
      send(globe, turn + Math.round((globe.x - turn) / (Math.PI * 2)) * Math.PI * 2);
    },
    turnLap(photos: number) {
      send(lap, Math.round(lap.target + photos));
    },
    /** The crank moves everything. */
    turnCrank(by: number) {
      crank.target += by;
      lap.target += (by / (Math.PI * 2)) * GEAR.lap;
      globe.target -= (by / (Math.PI * 2)) * GEAR.globe;
    },
    crankSpeed(speed: 'held' | 'loose' | 'sent') {
      for (const s of [crank, lap, globe]) s.speed = { held: HELD, loose: LOOSE, sent: SENT }[speed];
    },
    hint(next: Section | null) {
      if (next === hint) return;
      if (next === 'orbitarium') send(globe, globe.target - WEDGE);
      hint = next;
      quiet = 0;
      answer();
    },
    point(next: Target | null) {
      pointed = next;
      answer();
    },
    visit(view: View) {
      hint = null;
      if (view.place === 'orbitarium' || view.place === 'author') rig.face(view.author);
      quiet = 0;
      answer();
    },
    /** Nothing travels: the next frame shows everything in its place. */
    settle() {
      springs.forEach(settle);
    },
    /** Advances everything. `idle`: the place lets the model turn by itself. Says whether something still moves. */
    step(dt: number, idle: boolean): boolean {
      let moving = false;
      for (const s of springs) if (s.x !== s.target || s.v) moving = stepSpring(s, dt) || moving;
      if (whirl.x > 0) carry(lap, whirl.x * WHIRL * dt);
      quiet = held ? 0 : quiet + dt;
      const drifting = idle && !held && !reduced() && quiet > IDLE.after && quiet < IDLE.after + IDLE.during;
      if (drifting) {
        const t = quiet - IDLE.after;
        const rate = clamp01(t / IDLE.ramp) * clamp01((IDLE.during - t) / IDLE.ramp);
        carry(globe, IDLE.globe * rate * dt);
        carry(lap, IDLE.lap * rate * dt);
      }
      pose.globe = globe.x;
      pose.lap = lap.x;
      pose.crank = crank.x;
      pose.lift = lift.x;
      pose.drawer = drawer.x;
      raised.forEach((s, i) => {
        pose.raised[i] = s.x;
      });
      return moving || held || drifting || whirl.x > 0;
    },
    /** Seconds until the model starts to turn by itself: a studio that stopped drawing has to wake up for it. */
    untilIdle: () => (reduced() ? Infinity : quiet < IDLE.after ? IDLE.after - quiet : Infinity),
    /** Time that passed while nothing was drawn. */
    rest(seconds: number) {
      quiet += seconds;
    },
    photo: () => mod(Math.round(lap.x), PHOTOS)
  };
  return rig;
}
export type Rig = ReturnType<typeof createRig>;
