import { AUTHORS, GAMES, RIM, RING_GAP, ringInner } from '../dome/geometry';
import { TAU } from '../dome/math';

// The metal plate is the dome seen from above, from outside. vite.config.ts writes this markup into
// index.html, so it is painted before any script arrives. Its seams are the rings and the cuts of the
// globe right under it: same numbers, one unit = radius of the globe.

const n = (value: number) => Number(value.toFixed(3));
const FAR = 12;
const RIVETS = 9;

const circles = [1, ...Array.from({ length: GAMES + 1 }, (_, i) => ringInner(i) - RING_GAP / 2)];
const cuts = Array.from({ length: AUTHORS }, (_, i) => ((i + 0.5) / AUTHORS) * TAU);

/** Each seam is a groove: a dark line with a light one beside it. */
const groove = (shape: string) => `<g class="plate-light">${shape}</g><g class="plate-dark">${shape}</g>`;
const rivets = cuts
  .flatMap(angle =>
    Array.from({ length: RIVETS }, (_, k) => RIM + 0.22 + k * 0.32).flatMap(d =>
      [-0.07, 0.07].map(side => `<circle cx="${n(Math.cos(angle) * d - Math.sin(angle) * side)}" cy="${n(Math.sin(angle) * d + Math.cos(angle) * side)}" r=".016"/>`)
    )
  )
  .join('');
const seams =
  groove(
    circles.map(r => `<circle r="${n(r)}"/>`).join('') + `<path d="${cuts.map(a => `M0 0L${n(Math.cos(a) * FAR)} ${n(Math.sin(a) * FAR)}`).join('')}"/>`
  ) + `<g class="plate-rivets">${rivets}</g>`;

const view = `viewBox="${n(-RIM)} ${n(-RIM)} ${n(2 * RIM)} ${n(2 * RIM)}"`;
const corner = (angle: number) => `calc(50% + ${n(Math.cos(angle) * 150)}vmax) calc(50% + ${n(Math.sin(angle) * 150)}vmax)`;

const wedges = Array.from({ length: AUTHORS }, (_, i) => {
  const angle = (i / AUTHORS) * TAU;
  const half = TAU / AUTHORS / 2 + 0.0006; // a hair wider, so no gap shows while it is closed
  return `<div class="plate-wedge" data-angle="${n(angle)}" style="clip-path:polygon(50% 50%,${corner(angle - half)},${corner(angle + half)})"><i></i><svg ${view}><use href="#plate-seams"/></svg></div>`;
}).join('');

export const plateHtml = `<div id="plate">
<svg width="0" height="0" aria-hidden="true"><defs><g id="plate-seams">${seams}</g></defs></svg>
<div aria-hidden="true">${wedges}</div>
<p class="plate-name" aria-hidden="true"><span>Frontier</span> <span>Models</span></p>
<p class="plate-count" role="status"></p>
</div>
<noscript><style>#plate{display:none}</style></noscript>`;
