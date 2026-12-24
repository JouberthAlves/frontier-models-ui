// "Each one invented a track": the real circuits at the same scale. The chosen one is a photo of its own
// game cut out in the shape of the circuit; the dot runs the lap tied to the rings.
import { isGenerous } from '../../lib/connection';
import { fractionAt } from '../../lib/lap';
import { mod } from '../../lib/math';
import { prefersReducedMotion } from '../../lib/motion';
import { frameOf, photoOf } from './photo';
import { align, boxOf, FIELD, pathOf, pointAt, shapes, type Box, type Point } from './shapes';

const NS = 'http://www.w3.org/2000/svg';
const MORPH = 750;
const PHOTO_FADE = 400;
/** ms on a circuit before the photos of the ones beside it are fetched. */
const REST = 1200;
/** Points of the line that the tail covers. */
const TAIL = 20;
/** Height of the paper over the table, as the length of its shadow in metres of the drawing. */
const LIFT = 24;

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number> = {}, ...children: Element[]): SVGElementTagNameMap[K] {
  const element = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  element.append(...children);
  return element;
}

/** A photo in the drawing. It goes from one box to another while the shape changes, and covers it all the way. */
interface Print {
  image: SVGImageElement;
  picture: HTMLImageElement;
  game: number;
  from: Box;
  to: Box;
}

interface TrackOptions {
  game: number;
  /** Where the sheets will be: its size says which file of a photo is enough. */
  box: HTMLElement;
  onPick: (game: number) => void;
  /** Pointer over a circuit, null when it leaves. */
  onPoint: (game: number | null) => void;
}

/** Two sheets, one over the other: the paper, painted only when the circuit changes, and what runs over it. */
export function createTrack({ game, box: room, onPick, onPoint }: TrackOptions) {
  const viewBox = `0 0 ${FIELD.w} ${FIELD.h}`;
  const clipId = 'track-shape';
  const clip = svg('path');
  const shadow = svg('path', { class: 'track__shadow' });
  const sheet = svg('path', { class: 'track__sheet' });
  const outline = svg('path', { class: 'track__outline' });
  const pictures = svg('g', { 'clip-path': `url(#${clipId})` });
  const lines = shapes.map(shape => svg('path', { d: pathOf(shape.points) }));
  // Bottom to top. The other circuits come first: none of them may show over the photo.
  const paper = svg(
    'svg',
    { class: 'track__paper', viewBox, 'aria-hidden': 'true' },
    svg('clipPath', { id: clipId }, clip),
    svg('g', { class: 'track__lines' }, ...lines),
    shadow,
    sheet,
    pictures,
    outline
  );

  const tail = svg('path', { class: 'track__tail' });
  // A line with no length and round ends: a dot with the same size in px however small the drawing is.
  const dot = svg('g', {}, svg('path', { class: 'track__dot is-rim' }), svg('path', { class: 'track__dot' }));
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
  const run = svg('svg', { class: 'track__run', viewBox, 'aria-hidden': 'true' }, tail, dot, svg('g', { class: 'track__handles' }, ...handles));

  let chosen = -1;
  let form: Point[] = [];
  let shift = 0;
  let photo = 0;
  let request = 0;
  let turn = 0;
  let timer = 0;
  const prints: Print[] = [];
  /** How far the shape is on the way from the box it left to the chosen circuit. */
  let gone = 1;
  let left: Box = shapes[game].box;

  function drawDot() {
    const shape = shapes[chosen];
    const n = form.length;
    const lap = fractionAt(shape.u, photo) * n;
    const index = mod((shape.turn > 0 ? lap : n - 1 - lap) - shift, n);
    const [x, y] = pointAt(form, index);
    for (const path of dot.children) path.setAttribute('d', `M${x.toFixed(1)} ${y.toFixed(1)}h0`);
    const passed = Array.from({ length: TAIL + 1 }, (_, j) => pointAt(form, index - shape.turn * j));
    tail.setAttribute('d', pathOf(passed).slice(0, -1));
  }

  function drawForm() {
    const d = pathOf(form);
    for (const path of [clip, shadow, sheet, outline]) path.setAttribute('d', d);
    prints.forEach(place);
    drawDot();
  }

  function place({ image, from, to }: Print) {
    const at = (key: keyof Box) => String(from[key] + (to[key] - from[key]) * gone);
    image.setAttribute('x', at('x'));
    image.setAttribute('y', at('y'));
    image.setAttribute('width', at('w'));
    image.setAttribute('height', at('h'));
  }

  function morph(goal: Point[]) {
    const from = form;
    const start = performance.now();
    cancelAnimationFrame(request);
    request = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, now - start) / MORPH);
      gone = 1 - (1 - t) ** 4;
      form = from.map(([x, y], j) => [x + (goal[j][0] - x) * gone, y + (goal[j][1] - y) * gone]);
      drawForm();
      if (t < 1) request = requestAnimationFrame(step);
    });
  }

  async function fill(index: number) {
    const mine = ++turn;
    const px = room.clientWidth * (window.devicePixelRatio || 1);
    window.clearTimeout(timer);
    const picture = await photoOf(index, px);
    // Without a photo the paper and its outline still tell the circuit.
    if (!picture || mine !== turn) return;
    const heart: Point = [left.x + left.w / 2, left.y + left.h / 2];
    const image = svg('image', { href: picture.src, preserveAspectRatio: 'none' });
    const print: Print = { image, picture, game: index, from: frameOf(index, picture, { box: left, heart }), to: frameOf(index, picture, shapes[index]) };
    place(print);
    prints.push(print);
    pictures.append(image);
    // The older photo stays under it until the fade ends.
    window.setTimeout(() => {
      prints.splice(0, prints.indexOf(print)).forEach(older => older.image.remove());
    }, PHOTO_FADE + 20);
    // The buttons lead to the ones beside it: their photos come before the hand does.
    if (isGenerous()) timer = window.setTimeout(() => [1, -1].forEach(by => void photoOf(mod(index + by, shapes.length), px)), REST);
  }

  function choose(index: number) {
    if (index === chosen) return;
    lines[chosen]?.classList.remove('is-chosen');
    lines[index].classList.add('is-chosen');
    const first = chosen < 0;
    chosen = index;
    const goal = align(shapes[index].points, form);
    shift = goal.shift;
    const still = first || prefersReducedMotion();
    gone = still ? 1 : 0;
    left = first ? shapes[index].box : boxOf(form);
    // Until the new photo comes the one that was there goes along, so the paper is never half empty.
    for (const print of prints) {
      const box = (key: 'x' | 'y' | 'width' | 'height') => Number(print.image.getAttribute(key));
      print.from = { x: box('x'), y: box('y'), w: box('width'), h: box('height') };
      print.to = frameOf(print.game, print.picture, shapes[index]);
    }
    if (still) {
      cancelAnimationFrame(request);
      form = goal.points;
      drawForm();
    } else morph(goal.points);
    void fill(index);
  }
  choose(game);

  return {
    sheets: [paper, run],
    /** Changes the chosen circuit: one shape turns into the other. */
    choose,
    /** Ring position, 0 to 40: the dot goes to the same stretch of this circuit. */
    setLap(next: number) {
      if (next === photo) return;
      photo = next;
      drawDot();
    },
    /** Unit vector on screen along which the sun of the studio casts the shadow of the paper. */
    setShadow({ x, y }: { x: number; y: number }) {
      const transform = `translate(${(x * LIFT).toFixed(1)} ${(y * LIFT).toFixed(1)})`;
      if (shadow.getAttribute('transform') !== transform) shadow.setAttribute('transform', transform);
    },
    dispose() {
      cancelAnimationFrame(request);
      window.clearTimeout(timer);
      turn++;
      paper.remove();
      run.remove();
    }
  };
}
export type TrackDrawing = ReturnType<typeof createTrack>;
