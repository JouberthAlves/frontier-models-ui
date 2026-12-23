import type { Rect } from '../../studio/types';
import { endOf, type Mark, type Point } from './room';

// The drawings of the guide, in px of the page: arrows of ink on the table, dots of paper on the pieces, and the line
// from the words to them.

const n = (value: number) => value.toFixed(1);
/** px of line under which the words simply stand beside the mark. */
const SHORT = { table: 24, paper: 6 };
/** Over the size of a dot of paper: how long it gets for an arrow, the arrow, and the ring that says "press". */
const PAPER = { long: 2.1, arrow: 1.45, ring: 0.45 };
/** The two strokes of a head, in px, and how far they open. */
const HEAD = { table: 9, paper: 6.5, open: 0.52 };

/** Point of a bent arrow, so many px along it from its middle, and the way it goes there. */
function along({ x, y, turn, bend }: Mark, far: number) {
  const angle = far * bend;
  const [ahead, aside] = Math.abs(bend) < 1e-5 ? [far, 0] : [Math.sin(angle) / bend, (1 - Math.cos(angle)) / bend];
  return { x: x + ahead * Math.cos(turn) - aside * Math.sin(turn), y: y + ahead * Math.sin(turn) + aside * Math.cos(turn), way: turn + angle };
}
/** An arrow with two heads. */
function arrow(mark: Mark, half: number, head: number): string {
  const points = Array.from({ length: 13 }, (_, k) => along(mark, (k / 6 - 1) * half));
  const strokes = ({ x, y, way }: ReturnType<typeof along>, back: number) =>
    [-1, 1].map(side => `M${n(x)} ${n(y)}l${n(-back * head * Math.cos(way + side * HEAD.open))} ${n(-back * head * Math.sin(way + side * HEAD.open))}`).join('');
  return `M${points.map(({ x, y }) => `${n(x)} ${n(y)}`).join('L')}${strokes(points[12], 1)}${strokes(points[0], -1)}`;
}
function line(from: Point, mark: Mark): string {
  const [dx, dy] = [mark.x - from.x, mark.y - from.y];
  const whole = Math.hypot(dx, dy);
  if (whole - mark.size < (mark.table ? SHORT.table : SHORT.paper)) return '';
  const share = (whole - mark.size) / whole;
  return `M${n(from.x)} ${n(from.y)}L${n(from.x + dx * share)} ${n(from.y + dy * share)}`;
}

/** Fills the four shapes of the drawing: the line, the arrow on the table, the paper on the piece and what is on it.
 *  `far`: the words are in a quiet place, too far for a line. */
export function draw(drawing: SVGSVGElement, gesture: 'drag' | 'click' | 'point', mark: Mark | undefined, words: Rect, far: boolean) {
  const [way, ink, paper, sign] = drawing.children;
  drawing.style.display = mark ? '' : 'none';
  if (!mark) return;
  const { x, y, size, table } = mark;
  way.setAttribute('d', far ? '' : line(endOf(words, mark), mark));
  ink.setAttribute('d', table ? arrow(mark, size - 4, HEAD.table) : '');
  const drags = gesture === 'drag';
  const [w, h] = table || gesture === 'point' ? [0, 0] : [drags ? PAPER.long * size : size, size];
  for (const [key, value] of Object.entries({ x: x - w, y: y - h, width: 2 * w, height: 2 * h, rx: h })) paper.setAttribute(key, n(value));
  const r = size * PAPER.ring;
  sign.setAttribute('d', !w ? '' : drags ? arrow(mark, PAPER.arrow * size, HEAD.paper) : `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0`);
}
