import { firstPictures } from '../data/assets';
import { loadFiles } from '../lib/images';
import { clamp01, easeInOut, mix } from '../lib/math';
import { prefersReducedMotion } from '../lib/motion';
import { deepLinked, getState } from '../state/store';
import { getVersion } from '../state/version';
import type { EntryPose, Studio } from '../studio/types';
import { letters } from './letters';

const SEEN = 'fm-entry';
/** Past this, the studio opens with what it has and the rest fades in. Who skips the entry waits only a moment. */
const CEILING = 12000;
const MOMENT = 1200;
/** Past this the page opens even with no studio: its words and links are there, and the studio comes up behind them. */
const LAST = 20000;
/** The sun takes at least this long to cross the table, even with every picture at hand. */
const CROSSING = 1300;
/** While the next picture does not come it goes on, much slower, over a part of its share: it never looks stuck. */
const CREEP = { pace: 0.12, share: 0.9 };
/** The name leaves, the model shows up in the room it left and the camera comes down: ms, and when each part
 *  starts and ends. Ink letters over the dark rings would not read. */
const OPENING = 3800;
const FLIGHT = [0, 0.38];
const MODEL = [0.2, 0.4];
const DESCENT = [0.3, 1];
const DARK = 180;
const SUNRISE = 1700;

interface EntryOptions {
  /** The engine, which is still being downloaded. */
  studio: Promise<Studio>;
  /** "3 de 13 imagens" */
  count: (arrived: number, total: number) => string;
  /** The two words of the title in the page, where the name lands. Laid out, even if hidden. */
  title: () => HTMLElement[];
  /** The camera stopped (or there was no descent): the page already answers, the sun comes on over it. */
  onArrive: () => void;
}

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

/** The page opened over the bare table: the studio stays out of the picture until it has one, and then comes up. */
async function comeLate(opening: Promise<Studio>) {
  const canvas = document.querySelector<HTMLElement>('.studio');
  if (!canvas) return;
  canvas.style.opacity = '0';
  const studio = await opening;
  while (!studio.ready) await new Promise(resolve => window.setTimeout(resolve, 100));
  canvas.style.opacity = '';
  canvas.animate({ opacity: [0, 1] }, { duration: 600, easing: 'ease-out' });
}

/** The table in the shade, the descent and the sun. Resolves when the studio is lit. */
export async function runEntry({ studio: opening, count, title, onArrive }: EntryOptions): Promise<void> {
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
  let skipped = 0;
  const skip = () => {
    skipped ||= performance.now();
  };
  window.addEventListener('pointerup', skip);
  window.addEventListener('keydown', skip);
  const short = () => skipped > 0 || seen() || deepLinked || prefersReducedMotion();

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
  // The photos of the still version are asked for by its own engine: there is nothing to count.
  const sources = getVersion() === '3d' ? firstPictures(getState()) : [];
  const total = Math.max(1, sources.length);
  let arrived = 0;
  const pictures = loadFiles(sources, done => {
    arrived = done;
  });
  const fonts = letters();
  const pose: EntryPose = { descent: 0, model: 0, sun: 0 };
  const descends = !short();
  const here: { studio?: Studio } = {};
  const loaded = opening.then(engine => {
    here.studio = engine;
    if (descends && !open) engine.enter(pose);
    return engine.load();
  });
  let fly: ReturnType<typeof flightOf> | null = null;
  // The window may change size, or turn, at any moment: the flight is measured again.
  const measure = () => {
    fly = null;
  };
  window.addEventListener('resize', measure);
  let done = false;
  let open = false;
  const finish = () => {
    done = true;
  };
  void Promise.all([loaded, fonts, pictures]).then(finish, finish);
  /** Everything came, or it is time to go on without some of it. */
  const enough = (now: number) => {
    if (done || now > LAST) return true;
    return Boolean(here.studio?.ready) && (now > CEILING || (skipped > 0 && now > skipped + MOMENT));
  };

  // Real progress: the sun goes as far as the pictures that came, at its own pace, and never back.
  let shown = 0;
  await new Promise<void>(resolve => {
    let before = performance.now();
    requestAnimationFrame(function frame(now) {
      const step = Math.max(0, ((now - before) / CROSSING) * total);
      before = now;
      open = enough(now);
      const goal = open ? total : arrived;
      if (shown < goal) shown = Math.min(goal, shown + step);
      else if (shown < total) shown = Math.max(shown, Math.min(goal + CREEP.share, shown + (step / total) * CREEP.pace));
      plate.style.setProperty('--progress', String(mix(dawn, 1, shown / total)));
      const text = sources.length > 1 ? count(Math.min(arrived, Math.floor(shown)), total) : '';
      if (label.textContent !== text) label.textContent = text;
      if (open && (shown >= total || short())) resolve();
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

  const { studio } = here;
  if (!studio?.ready) void comeLate(opening);
  if (!descends || short() || !studio?.live) {
    studio?.enter(null);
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
