import { clamp01, mod, type Spring } from '../lib/math';
import { CRANK, PHOTOS, RINGS, WEDGE } from './measures';
import { turnTo, type Pose } from './pose';
import type { Springs } from './springs';
import type { Target } from './types';

/** Speeds of the springs: in the hand a piece drags behind a little, let go it runs on for about a second. */
const HELD = 15;
const LOOSE = 4.2;
const SENT = 5.5;

/** The model at rest turns very slowly: the globe once in 2 minutes, the rings the other way once in 4. */
const IDLE = { after: 6, during: 120, ramp: 2, globe: (Math.PI * 2) / 120, lap: PHOTOS / 240 };
/** One turn of the crank: photos of the rings, and radians of the globe the other way. */
const GEAR = { lap: PHOTOS / 5, globe: Math.PI / 6 };
/** What a piece does under the pointer. */
const ANSWER = { ring: 0.03, drawer: 0.05 };

/** What the hand moves in every place: globe, rings and crank, and the small answer of a piece that is pointed at. */
export function createRig(springs: Springs, reduced: () => boolean) {
  const globe = springs.make(0, SENT);
  const lap = springs.make(0, SENT);
  const crank = springs.make(CRANK.rest, SENT);
  const drawer = springs.make(0, 7);
  const grip = { crank: springs.make(0, 12), drawer: springs.make(0, 12) };
  const raised = Array.from({ length: RINGS }, () => springs.make(0, 11));

  let quiet = 0;
  let held = false;

  const send = (s: Spring, target: number) => {
    s.speed = SENT;
    s.target = target;
  };

  const rig = {
    globe,
    lap,
    crank,
    drawer,
    grip,
    /** Moves a spring and its target together: a drift, not a push. */
    carry(s: Spring, by: number) {
      s.x += by;
      s.target += by;
    },
    /** Something touched the model: it does not turn by itself for a while. */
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
    /** The globe goes on by so many wedges. */
    turnWedges(count: number) {
      send(globe, globe.target + count * WEDGE);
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
    point(target: Target | null) {
      raised.forEach((s, i) => {
        s.target = target?.kind === 'ring' && target.index === i ? ANSWER.ring : 0;
      });
      const overDrawer = target?.kind === 'drawer';
      grip.crank.target = target?.kind === 'crank' ? 1 : 0;
      grip.drawer.target = overDrawer ? 1 : 0;
      if (overDrawer) drawer.speed = 7;
      drawer.target = overDrawer ? ANSWER.drawer : 0;
    },
    /** Turns the model by itself, where the place lets it (`idle`). Says whether it does. */
    step(dt: number, idle: boolean): boolean {
      quiet = held ? 0 : quiet + dt;
      const drifting = idle && !held && !reduced() && quiet > IDLE.after && quiet < IDLE.after + IDLE.during;
      if (drifting) {
        const t = quiet - IDLE.after;
        const rate = clamp01(t / IDLE.ramp) * clamp01((IDLE.during - t) / IDLE.ramp);
        rig.carry(globe, IDLE.globe * rate * dt);
        rig.carry(lap, IDLE.lap * rate * dt);
      }
      return held || drifting;
    },
    /** What the hand did, over the model at rest. The places come after it. */
    write(pose: Pose) {
      pose.globe = globe.x;
      pose.lap = lap.x;
      pose.crank = crank.x;
      pose.drawer = drawer.x;
      raised.forEach((s, i) => {
        pose.rings[i].height += s.x;
        pose.rings[i].raised = s.x;
      });
    },
    /** Seconds until the model starts to turn by itself: a studio that stopped drawing has to wake up for it. */
    untilIdle: () => (reduced() || quiet >= IDLE.after ? Infinity : IDLE.after - quiet),
    /** Time that passed while nothing was drawn. */
    rest(seconds: number) {
      quiet += seconds;
    },
    photo: () => mod(Math.round(lap.x), PHOTOS)
  };
  return rig;
}
export type Rig = ReturnType<typeof createRig>;
