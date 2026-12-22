// "Each one invented a track": the real circuits at the same scale. The chosen one is outlined and filled
// with a photo of its own game; the dot runs the lap tied to the ring.
import './track.css';
import { racingArena, sceneSrc } from '../data/archive';
import { arenaTracks } from '../data/tracks';
import { prefersReducedMotion } from '../lib/motion';
import { TRACK_SIZE } from './geometry';
import { fractionAt } from './lap';
import { mod } from './math';

type Point = [number, number];

const NS = 'http://www.w3.org/2000/svg';
const { w: W, h: H } = TRACK_SIZE;
const MORPH = 750;
const TAIL = 20;
/** S3 is the beach; S4, the cliff, where the beach of the game shows almost no sea. */
const BACKDROP: Record<string, number> = { 'fable-5.2-v4': 4, 'gemini-4-neon-v3.5': 4 };

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number> = {}, ...children: Element[]): SVGElementTagNameMap[K] {
  const element = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  element.append(...children);
  return element;
}
const pathOf = (points: Point[]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;

/** Circuits centred on the drawing and all drawn clockwise, so a shape does not twist into another.
 *  `turn` keeps the direction of the race. */
const shapes = arenaTracks.map(({ p, u }) => {
  const xs = p.map(point => point[0]);
  const zs = p.map(point => point[1]);
  const left = (Math.min(...xs) + Math.max(...xs) - W) / 2;
  const top = (Math.min(...zs) + Math.max(...zs) - H) / 2;
  const points = p.map(([x, z]): Point => [x - left, z - top]);
  const area = points.reduce((sum, [x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length];
    return sum + x * ny - nx * y;
  }, 0);
  return { u, turn: area > 0 ? 1 : -1, points: area > 0 ? points : points.reverse() };
});

interface TrackOptions {
  game: number;
  onPick: (game: number) => void;
  /** Pointer over a circuit, null when it leaves. */
  onPoint: (game: number | null) => void;
}

export function createTrack({ game, onPick, onPoint }: TrackOptions) {
  const clipId = 'track-shape';
  const clip = svg('path');
  const outline = svg('path', { class: 'track__outline' });
  const tail = svg('path', { class: 'track__tail' });
  const dot = svg('circle', { class: 'track__dot', r: 21 });
  const pictures = svg('g', { 'clip-path': `url(#${clipId})` });
  const lines = shapes.map(shape => svg('path', { d: pathOf(shape.points) }));
  const handles = shapes.map((shape, i) => {
    const handle = svg('path', { d: pathOf(shape.points) });
    handle.addEventListener('click', () => onPick(i));
    handle.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse') return;
      lines[i].classList.add('is-near');
      onPoint(i);
    });
    handle.addEventListener('pointerleave', () => {
      lines[i].classList.remove('is-near');
      onPoint(null);
    });
    return handle;
  });
  // The projected line is a tube of light as well: the same path, wider and fainter, around a core almost white.
  const halos = ['is-wide', 'is-near-line'].map(name => svg('path', { class: `track__halo ${name}` }));
  const element = svg(
    'svg',
    { class: 'track', viewBox: `0 0 ${W} ${H}`, role: 'img' },
    svg('clipPath', { id: clipId }, clip),
    pictures,
    svg('g', { class: 'track__lines' }, ...lines),
    ...halos,
    outline,
    tail,
    dot,
    svg('g', { class: 'track__handles' }, ...handles)
  );

  let chosen = -1;
  let form: Point[] = [];
  let from: Point[] = [];
  let goal: Point[] = [];
  let shift = 0;
  let photo = 0;
  let request = 0;
  let turn = 0;

  // The list starts at the point that leaves both shapes closest: the change stays short.
  function align(points: Point[]): Point[] {
    const n = points.length;
    let least = Infinity;
    shift = 0;
    if (form.length) {
      for (let s = 0; s < n; s += 2) {
        let sum = 0;
        for (let j = 0; j < n; j += 6) {
          const [x, y] = points[(j + s) % n];
          sum += (x - form[j][0]) ** 2 + (y - form[j][1]) ** 2;
        }
        if (sum < least) {
          least = sum;
          shift = s;
        }
      }
    }
    return points.map((_, j) => points[(j + shift) % n]);
  }

  function pointAt(index: number): string {
    const w = mod(index, form.length);
    const a = Math.floor(w);
    const [x, y] = form[a];
    const [nx, ny] = form[(a + 1) % form.length];
    return `${(x + (nx - x) * (w - a)).toFixed(1)} ${(y + (ny - y) * (w - a)).toFixed(1)}`;
  }

  function drawDot() {
    const shape = shapes[chosen];
    const n = form.length;
    const lap = fractionAt(shape.u, photo) * n;
    const index = (shape.turn > 0 ? lap : n - 1 - lap) - shift;
    const [x, y] = pointAt(index).split(' ');
    dot.setAttribute('cx', x);
    dot.setAttribute('cy', y);
    tail.setAttribute('d', `M${Array.from({ length: TAIL + 1 }, (_, j) => pointAt(index - shape.turn * j)).join('L')}`);
  }

  function drawForm() {
    const d = pathOf(form);
    clip.setAttribute('d', d);
    outline.setAttribute('d', d);
    for (const halo of halos) halo.setAttribute('d', d);
    drawDot();
  }

  function morph() {
    const start = performance.now();
    cancelAnimationFrame(request);
    request = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, now - start) / MORPH);
      const k = 1 - (1 - t) ** 4;
      form = from.map(([x, y], j) => [x + (goal[j][0] - x) * k, y + (goal[j][1] - y) * k]);
      drawForm();
      if (t < 1) request = requestAnimationFrame(step);
    });
  }

  async function fill(index: number) {
    const mine = ++turn;
    const { id } = racingArena[index];
    const picture = new Image();
    picture.src = sceneSrc(id, BACKDROP[id] ?? 3, 640);
    try {
      await picture.decode();
    } catch {
      return; // the outline alone still tells the circuit
    }
    if (mine !== turn) return;
    const image = svg('image', { href: picture.src, width: W, height: H, preserveAspectRatio: 'xMidYMid slice' });
    pictures.append(image);
    // The older photo stays under it until the fade ends.
    window.setTimeout(() => {
      while (image.previousSibling) image.previousSibling.remove();
    }, 420);
  }

  function choose(index: number) {
    if (index === chosen) return;
    lines[chosen]?.classList.remove('is-chosen');
    lines[index].classList.add('is-chosen');
    const first = chosen < 0;
    chosen = index;
    goal = align(shapes[index].points);
    if (first || prefersReducedMotion()) {
      form = goal;
      drawForm();
    } else {
      from = form;
      morph();
    }
    void fill(index);
  }
  choose(game);

  return {
    element,
    /** Changes the chosen circuit: one shape turns into the other. */
    choose,
    /** Draws a second circuit as a dashed line, or takes it away. */
    compare(other: number | null) {
      element.classList.toggle('is-pair', other !== null);
      lines.forEach((line, i) => line.classList.toggle('is-compared', i === other));
    },
    /** With a fixed scene on the wall the dot would point at the wrong place. */
    showLap(on: boolean) {
      element.classList.toggle('is-scene', !on);
    },
    /** Ring position, 0 to 40: the dot goes to the same stretch of this circuit. */
    setLap(next: number) {
      if (next === photo) return;
      photo = next;
      drawDot();
    },
    dispose() {
      cancelAnimationFrame(request);
      element.remove();
    }
  };
}
export type TrackDrawing = ReturnType<typeof createTrack>;
