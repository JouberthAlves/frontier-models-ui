// From the two pictures of a page, one without its letters and one with all of them in magenta, to what is wrong with each
// line of text.
import sharp from 'sharp';

/** Least contrast of small letters, and of large or bold ones. */
const [SMALL, LARGE] = [4.5, 3];
/** px around a letter that count as what is behind it. */
const NEAR = 2;
/** Share of what is behind a line that may be a piece of the model and not table or paper. */
const ON_PIECE = 0.015;
/** Fewer px of ink than this, and the line is under a paper or out of sight. */
const SEEN = 6;
/** px from a letter to the edge of the window. */
const EDGE = 8;
const LEAST = 14;

export async function readPicture(png) {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

const linear = Array.from({ length: 256 }, (_, v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
const light = (r, g, b) => 0.2126 * linear[r] + 0.7152 * linear[g] + 0.0722 * linear[b];
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const INK = light(24, 25, 24);

/** The open table, lit or in the shade, has one hue; paper and tags have almost none and are light, or are the ink tag. */
function isGround(r, g, b) {
  if (r > g && r / g > 1.24 && r / g < 1.86 && b < 0.45 * r) return contrast(light(r, g, b), INK) > 3.4;
  return (light(r, g, b) > 0.42 && r / Math.max(1, b) < 1.45) || (Math.abs(r - 24) < 4 && Math.abs(g - 25) < 4 && Math.abs(b - 24) < 4);
}

/** How much of the ink of the page covers each px of a box, from how far it went to magenta. */
function inkIn({ hidden, marked }, box) {
  const x0 = Math.max(0, Math.floor(box.left) - NEAR);
  const y0 = Math.max(0, Math.floor(box.top));
  const x1 = Math.min(hidden.width, Math.ceil(box.right) + NEAR);
  const y1 = Math.min(hidden.height, Math.ceil(box.bottom));
  const [w, h] = [Math.max(0, x1 - x0), Math.max(0, y1 - y0)];
  const ink = new Float32Array(w * h);
  const to = [255, 0, 255];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = 3 * ((y + y0) * hidden.width + x + x0);
      let [moved, way] = [0, 1];
      for (let c = 0; c < 3; c++) {
        const far = Math.abs(to[c] - hidden.data[i + c]);
        if (far > way) [moved, way] = [Math.abs(marked.data[i + c] - hidden.data[i + c]), far];
      }
      ink[y * w + x] = moved / way;
    }
  return { ink, x0, y0, w, h };
}

/** Rows and columns with ink in them. */
function extent({ ink, x0, y0, w, h }) {
  let [left, top, right, bottom, px] = [w, h, -1, -1, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (ink[y * w + x] < 0.35) continue;
      px++;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  return { px, box: { left: x0 + left, top: y0 + top, right: x0 + right + 1, bottom: y0 + bottom + 1 } };
}

const colorOf = text => (text.match(/[\d.]+/g) ?? ['24', '25', '24']).slice(0, 3).map(Number);
const at = (values, share) => values[Math.min(values.length - 1, Math.floor(values.length * share))];

/** What is behind the letters: contrast at the worst tenth, on average and in the worst letter, and how much of it is a
 *  piece of the model. */
function behind({ hidden }, area, piece) {
  const { ink, x0, y0, w, h } = area;
  const [r, g, b] = colorOf(piece.color);
  const own = light(Math.round(r), Math.round(g), Math.round(b));
  const strength = Math.min(1, piece.opacity);
  const letter = Math.max(8, Math.round(0.8 * (piece.size || h)));
  const cells = new Map();
  const values = [];
  let onPiece = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let near = false;
      for (let dy = -NEAR; dy <= NEAR && !near; dy++)
        for (let dx = -NEAR; dx <= NEAR && !near; dx++) {
          const [cx, cy] = [x + dx, y + dy];
          near = cx >= 0 && cy >= 0 && cx < w && cy < h && ink[cy * w + cx] > 0.4;
        }
      if (!near) continue;
      const i = 3 * ((y + y0) * hidden.width + x + x0);
      const [pr, pg, pb] = [hidden.data[i], hidden.data[i + 1], hidden.data[i + 2]];
      const ground = light(pr, pg, pb);
      const value = contrast(own * strength + ground * (1 - strength), ground);
      values.push(value);
      const cell = Math.floor(x / letter);
      const sum = cells.get(cell) ?? { sum: 0, n: 0 };
      sum.sum += value;
      sum.n++;
      cells.set(cell, sum);
      if (!isGround(pr, pg, pb)) onPiece++;
    }
  if (!values.length) return null;
  values.sort((a, c) => a - c);
  const letters = [...cells.values()].filter(({ n }) => n > 12).map(({ sum, n }) => sum / n);
  return {
    tenth: at(values, 0.1),
    mean: values.reduce((sum, value) => sum + value, 0) / values.length,
    letter: letters.length ? Math.min(...letters) : at(values, 0.1),
    best: at(values, 0.95),
    piece: onPiece / values.length
  };
}

const over = (a, b) => Math.min(Math.min(a.right, b.right) - Math.max(a.left, b.left), Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const common = (a, b) => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });
const inside = (a, b, slack = 1) => a.left >= b.left - slack && a.right <= b.right + slack && a.top >= b.top - slack && a.bottom <= b.bottom + slack;
const round = value => Math.round(value * 100) / 100;

/** @returns {{ kind: string, text: string, where: string, worst: any, much: number, box?: number[], with?: string }[]} */
export function faultsOf({ hidden, marked, found, tags, presses }) {
  const faults = [];
  const { width, height } = hidden;
  const lines = [];
  for (const piece of found) {
    // How far the line reaches, and what of it nothing cuts: past that, the ink in the picture is of somebody else.
    const { box: full, size, text, where } = piece;
    const area = inkIn({ hidden, marked }, piece.cuts.reduce((left, { box }) => common(left, box), full));
    const { px, box } = extent(area);
    const add = (kind, worst, much, more = {}) => faults.push({ kind, text, where, worst, much: round(much), box: [box.left, box.top, box.right, box.bottom].map(Math.round), ...more });
    const slides = [0, 1].map(axis => piece.cuts.some(cut => cut.slides[axis]) || (axis === 0 && /\.(print|archive|pile)/.test(piece.path)));
    // Written, and nobody can get to it.
    const lost = Math.max(slides[0] ? 0 : Math.max(-full.left, full.right - width), slides[1] ? 0 : Math.max(-(full.top + 0.16 * size), full.bottom - 0.2 * size - height));
    if (lost > 0.5) {
      const share = lost / Math.max(1, lost === full.right - width || lost === -full.left ? full.right - full.left : full.bottom - full.top);
      faults.push({ kind: share >= 1 ? 'out of the window' : 'cut by the window', text, where, worst: round(lost), much: 60 + Math.min(40, lost), box: [full.left, full.top, full.right, full.bottom].map(Math.round) });
    }
    if (px < SEEN) continue;
    lines.push({ ...piece, ink: box });
    const back = behind({ hidden }, area, piece);
    if (back) {
      const least = text === '(icon)' || size >= 24 || (size >= 18.66 && piece.weight >= 650) ? LARGE : SMALL;
      const worst = { tenth: round(back.tenth), letter: round(back.letter), mean: round(back.mean), best: round(back.best), piece: round(back.piece), size: round(size), px };
      // Ink that belongs on a paper of the studio, lit or in the shade.
      const printed = /\.(print|picked|sheet)/.test(piece.path);
      if (back.piece > ON_PIECE && !printed) add('on a piece', worst, 100 * back.piece + 10 * Math.max(0, 5 - back.letter));
      else if (Math.min(back.tenth, back.letter) < SMALL) add(least === LARGE && back.letter >= LARGE ? 'large, under 4.5' : 'contrast', worst, 10 * (least - back.letter));
      else if (back.best / back.tenth > 1.75) add('uneven', worst, 5 * (back.best / back.tenth - 1.75));
    }
    if (size && size < LEAST - 0.05) add('small', round(size), 5 * (LEAST - size));
    const edge = Math.min(box.left, box.top, width - box.right, height - box.bottom);
    const past = Math.max(-full.left, full.right - width);
    if (past > 0.5 && slides[0]) add('goes on past the window', round(past), 1);
    else if (edge < EDGE && lost <= 0.5) add('near the edge', edge, 5 * (EDGE - edge));
    for (const { by, box: cut } of piece.cuts) {
      if (cut.left <= 0 && cut.top <= 0 && cut.right >= width && cut.bottom >= height) continue;
      const [side, tall] = [Math.max(cut.left - full.left, full.right - cut.right), Math.max(cut.top - (full.top + 0.16 * size), full.bottom - 0.02 * size - cut.bottom)];
      if (side > 1 && past <= 0.5) add(slides[0] ? 'goes on at the side' : 'cut at the side', round(side), slides[0] ? 1 : 40 + side, { with: by });
      if (tall > 1) add(slides[1] ? 'goes on below' : 'cut in height', round(tall), slides[1] ? 1 : 40 + tall, { with: by });
    }
    for (const tag of tags) {
      if (tag.holds.includes(piece.id) || inside(box, tag.box)) continue;
      const depth = over(box, tag.box);
      if (depth > 1.5) add('edge of a tag', round(depth), 20 + depth, { with: tag.where });
    }
    for (const press of presses) {
      if (press.id === piece.control) continue;
      if (press.block === piece.block) continue;
      const depth = over(box, press.box);
      if (depth > 3) add('in another control', round(depth), 6 + depth, { with: press.where });
    }
  }
  for (let i = 0; i < lines.length; i++)
    for (let k = i + 1; k < lines.length; k++) {
      const [a, b] = [lines[i], lines[k]];
      // Lines of one paragraph stand as close as its letters ask for.
      if (a.block === b.block) continue;
      const depth = over(a.ink, b.ink);
      if (depth > 1.5) faults.push({ kind: 'text over text', text: `${a.text} / ${b.text}`, where: a.where, with: b.where, worst: round(depth), much: 40 + depth, box: [a.ink.left, a.ink.top, a.ink.right, a.ink.bottom] });
    }
  return faults;
}
