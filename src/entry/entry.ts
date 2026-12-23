import { firstPictures } from '../data/assets';
import { loadImages } from '../lib/images';
import { clamp01, easeInOut, mix } from '../lib/math';
import { prefersReducedMotion } from '../lib/motion';
import { deepLinked } from '../state/store';
import type { EntryPose, Studio } from '../studio/types';

const SEEN = 'fm-entry';
/** Past this, the studio opens with what it has and the rest fades in. */
const CEILING = 12000;
/** The sun takes at least this long to cross the table, even with every picture at hand. */
const CROSSING = 1300;
/** The name leaves, the model shows up in the room it left and the camera comes down: ms, and when each part
 *  starts and ends. Ink letters over the dark rings would not read. */
const OPENING = 3800;
const FLIGHT = [0, 0.38];
const MODEL = [0.2, 0.4];
const DESCENT = [0.3, 1];
const DARK = 180;
const SUNRISE = 1700;

interface EntryOptions {
  studio: Studio;
  /** "3 de 13 imagens" */
  count: (arrived: number, total: number) => string;
  /** The two words of the title in the page, where the name lands. Laid out, even if hidden. */
  title: () => HTMLElement[];
  /** The camera stopped (or there was no descent): the page already answers, the sun comes on over it. */
  onArrive: () => void;
}

const wait = (ms: number) => new Promise<void>(resolve => window.setTimeout(resolve, ms));
const during = ([start, end]: number[], t: number) => clamp01((t - start) / (end - start));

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

/** The name flies to the title as one piece. On the way the second word goes under the first: down, and only
 *  then to the left, so they never cross. */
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

/** The table in the shade, the descent and the sun. Resolves when the studio is lit. */
export async function runEntry({ studio, count, title, onArrive }: EntryOptions): Promise<void> {
  const plate = document.getElementById('plate');
  const table = plate?.querySelector<HTMLElement>('.plate-table');
  const name = plate?.querySelector<HTMLElement>('.plate-name');
  const label = plate?.querySelector<HTMLElement>('.plate-count');
  if (!plate || !table || !name || !label) return onArrive();
  const dawn = Number(getComputedStyle(plate).getPropertyValue('--progress')) || 0;
  plate.style.setProperty('--progress', String(dawn));
  plate.classList.add('is-live');

  // One touch, click or key jumps to the lit studio. On release: the entry leaves right away, and the end of the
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
  const pose: EntryPose = { descent: 0, model: 0, sun: 0 };
  const descends = !short();
  if (descends) studio.enter(pose);
  let fly: ReturnType<typeof flightOf> | null = null;
  // The window may change size, or turn, at any moment: the flight is measured again.
  const measure = () => {
    fly = null;
  };
  window.addEventListener('resize', measure);
  let done = false;
  void Promise.race([Promise.all([studio.load(), fonts, pictures]), wait(CEILING)]).then(() => {
    done = true;
  });

  // Real progress: the sun goes as far as the pictures that came, at its own pace, and never back.
  let shown = 0;
  await new Promise<void>(resolve => {
    let before = performance.now();
    requestAnimationFrame(function frame(now) {
      const step = ((now - before) / CROSSING) * total;
      before = now;
      shown = Math.min(done ? total : arrived, shown + Math.max(0, step));
      plate.style.setProperty('--progress', String(mix(dawn, 1, shown / total)));
      const text = count(Math.floor(shown), total);
      if (label.textContent !== text) label.textContent = text;
      if (done && (shown >= total || short())) resolve();
      else requestAnimationFrame(frame);
    });
  });

  const arrive = () => {
    window.removeEventListener('pointerup', skip);
    window.removeEventListener('keydown', skip);
    window.removeEventListener('resize', measure);
    remember();
    onArrive();
  };

  if (!descends || short() || !studio.live) {
    studio.enter(null);
    arrive();
    await plate.animate({ opacity: [1, 0] }, { duration: 350, easing: 'ease-out', fill: 'forwards' }).finished;
    plate.remove();
    return;
  }

  const land = () => {
    arrive();
    requestAnimationFrame(() => plate.remove()); // one frame later, when the title of the page is already painted
  };
  /** After a skip: straight to the lit studio. */
  const cut = () => {
    studio.enter(null);
    land();
  };

  /* ---------- descent ---------- */
  label.style.opacity = '0';
  // Under it the studio draws the same table, in the same shade.
  await table.animate({ opacity: [1, 0] }, { duration: 260, fill: 'forwards' }).finished;
  if (skipped) return cut();
  name.classList.add('is-flying');
  const words = [...name.querySelectorAll<HTMLElement>('span')];
  await animate(OPENING, t => {
    pose.model = during(MODEL, t);
    pose.descent = during(DESCENT, t);
    studio.enter(pose);
    fly ??= flightOf(words, title());
    fly(during(FLIGHT, t));
  });
  if (skipped) return cut();
  land();

  /* ---------- the sun ---------- */
  await animate(DARK, () => {});
  await animate(SUNRISE, t => {
    pose.sun = t;
    studio.enter(pose);
  });
  studio.enter(null);
}
