/** A frame that takes longer than this makes the picture smaller while things move. */
const SLOW = 22;
const FAST = 11;
/** On a 60 Hz screen no frame is ever faster than 16.7 ms, however idle the GPU: after this many good samples in a row a
 *  larger picture gets another chance. A failed one lowers the ceiling, so it does not go up and down for ever. */
const GOOD = 18;
const PATIENCE = 6;
/** Frames measured before deciding, or fewer when they already took this many ms. */
const SAMPLE = 14;
const ENOUGH = 1500;
/** Frames in a row that may fail before the studio gives up. One that failed says nothing about the next one, and with no
 *  next one the picture would stay as it is for good. */
const TRIES = 60;

interface LoopOptions {
  /** Moves everything by `dt` seconds and draws. Says whether something still moves. */
  frame(dt: number): boolean;
  /** Share of the full resolution to draw at, `smallest` to 1. */
  resize(quality: number): void;
  smallest: number;
  /** Seconds until something starts to move by itself, once all is still. */
  next(): number;
  /** Time that passed with nothing drawn. */
  rest(seconds: number): void;
}

/** Draws only while something moves. When the GPU cannot keep up the picture gets smaller, and once all is still it
 *  is drawn once more at full size: a studio at rest is always sharp. */
export function createLoop({ frame, resize, smallest, next, rest }: LoopOptions) {
  let request = 0;
  let timer = 0;
  let before = 0;
  let stopped = 0;
  let quality = 1;
  let ceiling = 1;
  let sharp = true;
  let shrink = false;
  let good = 0;
  const times: number[] = [];
  let failed = 0;
  let disposed = false;

  function measure(ms: number) {
    times.push(ms);
    const spent = times.reduce((sum, time) => sum + time, 0);
    if (times.length < SAMPLE && (times.length < 5 || spent < ENOUGH)) return;
    // The middle one: a tab that was away for a while, or one upload, says nothing about the GPU.
    const usual = times.sort((a, b) => a - b)[times.length >> 1];
    times.length = 0;
    good = usual < GOOD ? good + 1 : 0;
    if (usual > SLOW && quality > smallest) {
      ceiling = Math.max(smallest, quality * 0.92);
      quality = Math.max(smallest, quality * Math.max(0.7, Math.sqrt((SLOW * 0.8) / usual)));
    } else if ((usual < FAST || good >= PATIENCE) && quality < ceiling) {
      quality = Math.min(ceiling, quality * 1.1);
      good = 0;
    } else return;
    resize(quality);
    sharp = quality === 1;
  }

  function tick(now: number) {
    request = 0;
    if (disposed) return;
    const fresh = before === 0;
    if (!fresh) measure(now - before);
    if (shrink) {
      // Only here, just before a drawing: a canvas is empty from its new size on.
      shrink = false;
      resize(quality);
    }
    const dt = fresh ? 1 / 60 : Math.min(0.05, (now - before) / 1000);
    before = now;
    let moving = failed < TRIES;
    try {
      moving = frame(dt);
      failed = 0;
    } finally {
      // Also after an error, which goes on its way to the console.
      if (moving) request = requestAnimationFrame(tick);
    }
    if (moving) return;
    before = 0;
    stopped = now;
    if (!sharp) {
      resize(1);
      sharp = true;
      frame(0);
    }
    const seconds = next();
    if (Number.isFinite(seconds)) timer = window.setTimeout(wake, Math.max(50, seconds * 1000));
  }

  function wake() {
    if (disposed || request) return;
    window.clearTimeout(timer);
    if (stopped) rest((performance.now() - stopped) / 1000);
    stopped = 0;
    times.length = 0;
    if (sharp && quality < 1) {
      shrink = true;
      sharp = false;
    }
    request = requestAnimationFrame(tick);
  }

  return {
    wake,
    /** Draws right now, for whoever drives the frames from outside. */
    now() {
      if (disposed) return;
      frame(0);
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(request);
      window.clearTimeout(timer);
    }
  };
}
