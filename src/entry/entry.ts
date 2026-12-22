import type { Dome } from '../dome/dome';
import { clamp01, easeInOut, mix } from '../dome/math';
import type { EntryPose } from '../dome/types';
import { firstPictures, planetSrc, thumbSrc } from '../data/assets';
import { olderRuns, orbitArena } from '../data/archive';
import { loadImages } from '../lib/images';
import { prefersReducedMotion, whenIdle } from '../lib/motion';
import { BODIES, deepLinked } from '../state/store';

const SEEN = 'fm-entry';
/** Past this, the room opens with what it has and the rest fades in. */
const CEILING = 12000;
const OPEN = 1000;
const DESCENT = 2900;
const DARK = 200;
const LIGHTS = 1700;

interface EntryOptions {
  dome: Dome;
  /** "3 de 13 imagens" */
  count: (arrived: number, total: number) => string;
  /** The two words of the title in the page, where the name of the plate lands. Laid out, even if hidden. */
  title: () => HTMLElement[];
  /** The camera stopped (or there was no descent): the site already answers, the lights go on over it. */
  onArrive: () => void;
}

const wait = (ms: number) => new Promise<void>(resolve => window.setTimeout(resolve, ms));

function seen(): boolean {
  try {
    return window.sessionStorage.getItem(SEEN) !== null;
  } catch {
    return false;
  }
}
function remember() {
  try {
    window.sessionStorage.setItem(SEEN, '1');
  } catch {
    /* storage blocked: the entry plays again next time */
  }
}

/** Warms the browser cache with what the next places use, one file at a time. */
async function fetchRest() {
  const bodies = orbitArena.flatMap(author => BODIES.filter(body => body !== 'earth').map(body => planetSrc(author.id, body)));
  const thumbs = olderRuns.filter(run => run.thumb).map(run => thumbSrc(run.id));
  for (const src of [...bodies, ...thumbs]) {
    const response = await fetch(src, { priority: 'low' }).catch(() => null);
    await response?.blob().catch(() => null);
  }
}

/** The name of the plate flies to the title as one piece. On the way the second word goes under the first:
 *  down, and only then to the left, so they never cross. */
function flightOf(words: HTMLElement[], targets: HTMLElement[]) {
  for (const word of words) word.style.transform = '';
  const from = words.map(word => word.getBoundingClientRect());
  const to = from.map((box, i) => targets[i]?.getBoundingClientRect() ?? box);
  const scale = to[0].height / from[0].height;
  return (t: number) => {
    const flight = easeInOut(t);
    const size = mix(1, scale, flight);
    const left = easeInOut(clamp01((t - 0.3) / 0.7));
    const down = easeInOut(clamp01(t * 1.8));
    words.forEach((word, i) => {
      const x = from[i].left - from[0].left;
      const y = from[i].top - from[0].top;
      const right = (to[0].left - from[0].left) * flight + size * mix(x, (to[i].left - to[0].left) / scale, left) - x;
      const under = (to[0].top - from[0].top) * flight + size * mix(y, (to[i].top - to[0].top) / scale, down) - y;
      word.style.transform = `translate(${right}px, ${under}px) scale(${size})`;
    });
  };
}

/** The metal plate, its opening, the descent and the lights. Resolves when the room is lit. */
export async function runEntry({ dome, count, title, onArrive }: EntryOptions): Promise<void> {
  const plate = document.getElementById('plate');
  const name = plate?.querySelector<HTMLElement>('.plate-name');
  const label = plate?.querySelector<HTMLElement>('.plate-count');
  if (!plate || !name || !label) return onArrive();
  plate.classList.add('is-live');

  // One touch, click or key jumps to the lit room. On release: the plate leaves right away, and the end of the
  // same touch would press what was under it.
  let skipped = false;
  const skip = () => {
    skipped = true;
  };
  window.addEventListener('pointerup', skip);
  window.addEventListener('keydown', skip);
  const short = () => skipped || seen() || deepLinked || prefersReducedMotion();

  /** Runs `step` from 0 to 1. A skip leaves it where it is. */
  const animate = (ms: number, step: (t: number) => void) =>
    new Promise<void>(resolve => {
      const start = performance.now();
      requestAnimationFrame(function frame(now) {
        if (skipped) return resolve();
        const t = clamp01((now - start) / ms);
        step(t);
        if (t < 1) requestAnimationFrame(frame);
        else resolve();
      });
    });

  /* ---------- loading ---------- */
  const total = firstPictures.length;
  let arrived = 0;
  const pictures = loadImages(firstPictures, done => {
    arrived = done;
  });
  const fonts = document.fonts.load('700 1em Archivo').catch(() => undefined);
  const pose: EntryPose = { drop: 0, rise: 0, day: 1, lamp: 0, floor: 0, project: 0, radius: 1 };
  const descends = !short();
  const seams = plate.querySelector('.plate-wedge svg');
  let fly: ReturnType<typeof flightOf> | null = null;
  // The window may change size, or turn, at any moment: the seams and the flight are measured again.
  const measure = () => {
    if (seams?.isConnected) pose.radius = seams.clientWidth / 2;
    fly = null;
  };
  window.addEventListener('resize', measure);
  if (descends) {
    measure();
    dome.enter(pose);
  }
  let done = false;
  const ready = Promise.all([dome.load(Promise.race([pictures, wait(CEILING - 1000)])), fonts, pictures]);
  void Promise.race([ready, wait(CEILING)]).then(() => {
    done = true;
  });

  // Real progress, smoothed: it only grows.
  let shown = 0;
  await new Promise<void>(resolve => {
    requestAnimationFrame(function frame() {
      shown += (arrived - shown) * 0.12;
      if (done || total - shown < 0.15) shown = arrived;
      plate.style.setProperty('--progress', String(shown / total));
      plate.style.setProperty('--turn', `${200 + (shown / total) * 360}deg`);
      const text = count(Math.round(shown), total);
      if (label.textContent !== text) label.textContent = text;
      if (done) resolve();
      else requestAnimationFrame(frame);
    });
  });

  const arrive = () => {
    window.removeEventListener('pointerup', skip);
    window.removeEventListener('keydown', skip);
    window.removeEventListener('resize', measure);
    remember();
    onArrive();
    whenIdle(fetchRest);
  };

  if (!descends || short() || !dome.live) {
    dome.enter(null);
    arrive();
    await plate.animate({ opacity: [1, 0] }, { duration: 350, easing: 'ease-out', fill: 'forwards' }).finished;
    plate.remove();
    return;
  }

  const land = () => {
    arrive();
    requestAnimationFrame(() => plate.remove()); // one frame later, when the title of the page is already painted
  };
  /** After a skip: straight to the lit room, which comes in as a fade. */
  const cut = () => {
    dome.enter(null);
    land();
  };

  /* ---------- opening ---------- */
  await animate(220, () => {});
  label.style.opacity = '0';
  const wedges = [...plate.querySelectorAll<HTMLElement>('.plate-wedge')];
  const reach = Math.hypot(plate.clientWidth, plate.clientHeight) * 0.62;
  await animate(OPEN, t => {
    // First a crack, then the wedges run out.
    const open = reach * (t < 0.22 ? easeInOut(t / 0.22) * 0.012 : 0.012 + easeInOut((t - 0.22) / 0.78) * 0.99);
    for (const wedge of wedges) {
      const angle = Number(wedge.dataset.angle);
      wedge.style.transform = `translate(${Math.cos(angle) * open}px, ${Math.sin(angle) * open}px)`;
    }
    if (t > 0.3) name.classList.add('is-white');
  });
  if (skipped) return cut();
  for (const wedge of wedges) wedge.remove();

  /* ---------- descent ---------- */
  const words = [...name.querySelectorAll<HTMLElement>('span')];
  await animate(DESCENT, t => {
    pose.rise = Math.min(1, t / 0.34);
    pose.drop = clamp01((t - 0.18) / 0.82);
    // The daylight that came in through the roof stays behind.
    pose.day = 1 - easeInOut(clamp01((t - 0.12) / 0.68));
    dome.enter(pose);
    fly ??= flightOf(words, title());
    fly(clamp01((t - 0.22) / 0.6));
  });
  if (skipped) return cut();
  land();

  /* ---------- lights ---------- */
  await animate(DARK, () => {});
  await animate(LIGHTS, t => {
    pose.lamp = easeInOut(Math.min(1, t / 0.4));
    pose.floor = clamp01((t - 0.1) / 0.6);
    pose.project = Math.max(0, (t - 0.32) / 0.68);
    dome.enter(pose);
  });
  dome.enter(null);
}
