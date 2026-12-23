import type { Rect } from './types';

// The words of the page lie on the open table and nowhere else: whatever the window, the dark pieces of the model stay
// out of their boxes. The page says where the words are (`Layout.words`), and each place what its dark pieces are. The
// still version (src/ui/still) moves its photos by the same sum: nothing here may need three.js.

/** px around the words that stay open too. */
const AIR = 14;
/** px of the page that stay between the subject and the edge of its room. */
const EDGE = 26;
/** Ways the model may go, and how closely each one is looked at: a share of the height of the page. */
const WAYS = 16;
const STEP = 0.02;
/** The model gets smaller by this much at a time, and never below the last one. */
const SMALLER = 0.03;
const LEAST = 0.45;
/** To lose all of its size would be as bad as to go to the side by so much of the height of the page. */
const PRICE = 0.9;

/** Past this, in the same measure, it would no longer be the same picture: then it stays as it was. */
const FURTHEST = 0.8;

/** A closed convex line, in px of the page: x, y, x, y... */
export type Outline = number[];
export interface Move {
  /** px, and how large the subject stays. */
  x: number;
  y: number;
  k: number;
}

interface Scene {
  /** Each dark piece, with the subject moved: an outline may be larger than the window. The likeliest to be in the way first. */
  dark: ((move: Move) => Outline)[];
  /** What has to stay in the room of the model. */
  kept(move: Move): Rect;
  room: Rect;
  words: Rect[];
  height: number;
}

/** The box around a line, and which way it goes around. */
function boundsOf(line: Outline) {
  let [left, right, top, bottom, area] = [Infinity, -Infinity, Infinity, -Infinity, 0];
  for (let i = 0; i < line.length; i += 2) {
    const j = (i + 2) % line.length;
    left = Math.min(left, line[i]);
    right = Math.max(right, line[i]);
    top = Math.min(top, line[i + 1]);
    bottom = Math.max(bottom, line[i + 1]);
    area += line[i] * line[j + 1] - line[j] * line[i + 1];
  }
  return { left, right, top, bottom, way: Math.sign(area) || 1 };
}

/** A convex line and a box have a point in common, unless a straight line goes between them. */
export function touches(line: Outline, { x, y, w, h }: Rect, air: number, bounds = boundsOf(line)): boolean {
  const [left, top, right, bottom] = [x - air, y - air, x + w + air, y + h + air];
  if (bounds.right < left || bounds.left > right || bounds.bottom < top || bounds.top > bottom) return false;
  for (let i = 0; i < line.length; i += 2) {
    const j = (i + 2) % line.length;
    // The corner of the box that goes deepest into this side of the line.
    const [a, b] = [(line[j + 1] - line[i + 1]) * bounds.way, (line[i] - line[j]) * bounds.way];
    if (a * ((a > 0 ? left : right) - line[i]) + b * ((b > 0 ? top : bottom) - line[i + 1]) > 0) return false;
  }
  return true;
}

const within = (a: Rect, b: Rect) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;

/** The least the model has to move, or to lose of its size, for no word to lie on it. Nothing, where none does. */
export function clearWords({ dark, kept, room, words, height }: Scene): Move {
  const still: Move = { x: 0, y: 0, k: 1 };
  const open = (move: Move) =>
    !dark.some(piece => {
      const line = piece(move);
      const bounds = boundsOf(line);
      return words.some(word => touches(line, word, AIR, bounds));
    });
  if (!words.length || open(still)) return still;

  // Where the shot already leaves its room it may stay as far out, not further.
  const { x, y, w, h } = kept(still);
  const [left, top] = [Math.min(x, room.x + EDGE), Math.min(y, room.y)];
  const inside = { x: left, y: top, w: Math.max(x + w, room.x + room.w - EDGE) - left, h: Math.max(y + h, room.y + room.h - EDGE) - top };
  let best = still;
  // A photo that has to cover the window may not move at all, however far it is sent: this also ends its search.
  let least = FURTHEST;
  for (let k = 1; k >= LEAST; k -= SMALLER) {
    const lost = (1 - k) * PRICE;
    if (lost >= least) break;
    if (open({ x: 0, y: 0, k })) return { x: 0, y: 0, k };
    for (let way = 0; way < WAYS; way++) {
      const [side, down] = [Math.cos((way / WAYS) * Math.PI * 2) * height, Math.sin((way / WAYS) * Math.PI * 2) * height];
      const at = (far: number): Move => ({ x: side * far, y: down * far, k });
      const stays = (far: number) => within(kept(at(far)), inside);
      let far = STEP;
      while (far + lost < least && stays(far) && !open(at(far))) far += STEP;
      if (far + lost >= least + STEP || !stays(far) || !open(at(far))) continue;
      let near = far - STEP;
      for (let i = 0; i < 6; i++) {
        const middle = (near + far) / 2;
        if (open(at(middle))) far = middle;
        else near = middle;
      }
      if (far + lost >= least) continue;
      least = far + lost;
      best = at(far);
    }
  }
  return best;
}
