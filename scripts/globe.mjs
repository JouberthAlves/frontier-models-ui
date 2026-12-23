// Cuts the paper of the globe: one map of the Earth made of six wedges, one per author of the Orbitarium, in
// `current_arena` order from left to right. Reads public/planets/<runId>/earth-map-2048.webp (surface colour,
// without light) and writes public/globe/earth-2048.webp and earth-1024.webp.
// Run again when the arena or a map changes: node scripts/globe.mjs
import { mkdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';

const WIDTH = 2048;
const HEIGHT = 1024;
/** Where each slice starts, in degrees from the left edge of the map, picked by eye so that no two neighbours show the
 *  same continent. An author who is not here gets the slice with the best score. */
const CHOSEN = {
  'gpt-6.1-sol-source': 236,
  'grok-4.7-solar-source': 145,
  'gemini-4-argon-source': 240,
  'fable-5.2-source': 255,
  'gpt-6.3-astra-max-source': 250,
  'gpt-6.3-astra-persistent-source': 236
};
/** Longitudes are tried every few degrees. */
const STEP = 5;
/** What shows above the rings and faces the visitor, in degrees of latitude. */
const NORTH = 72;
const SOUTH = -28;

const { runs } = JSON.parse(await readFile('src/data/archive.json', 'utf8'));
const authors = runs.filter(run => run.benchmark === 'orbitarium' && run.category === 'current').sort((a, b) => a.order - b.order);
const wedge = 360 / authors.length;

/** Rough opponent colours of a pixel: lightness, red to green, yellow to blue. */
const opponent = (r, g, b) => [(r + g + b) / 3, r - g, (r + g) / 2 - b];
const spread = (sum, squares, n) => Math.sqrt(Math.max(0, squares / n - (sum / n) ** 2));

/** Per column of the map: how much each opponent colour adds up to, and how much of it is land. */
function columns(data) {
  const low = Math.round(((90 - NORTH) / 180) * HEIGHT);
  const high = Math.round(((90 - SOUTH) / 180) * HEIGHT);
  return Array.from({ length: WIDTH }, (_, x) => {
    const sums = [0, 0, 0];
    const squares = [0, 0, 0];
    let land = 0;
    let weight = 0;
    for (let y = low; y < high; y += 2) {
      const at = (y * WIDTH + x) * 3;
      const area = Math.cos(((90 - (y / HEIGHT) * 180) * Math.PI) / 180);
      const colour = opponent(data[at], data[at + 1], data[at + 2]);
      colour.forEach((value, k) => {
        sums[k] += value * area;
        squares[k] += value * value * area;
      });
      // Land is whatever is not blue, and not the grey or white of cloud and ice.
      if (colour[2] > 12) land += area;
      weight += area;
    }
    return { sums, squares, land, weight };
  });
}

/** Sea and land in equal parts, in colours far from each other: that is what a slice of a globe has to show. */
function score(slice) {
  const total = key => [0, 1, 2].map(k => slice.reduce((sum, column) => sum + column[key][k], 0));
  const weight = slice.reduce((sum, column) => sum + column.weight, 0);
  const land = slice.reduce((sum, column) => sum + column.land, 0) / weight;
  const [sums, squares] = [total('sums'), total('squares')];
  const [light, red, yellow] = [0, 1, 2].map(k => spread(sums[k], squares[k], weight));
  return { land, value: (0.5 * light + 1.5 * red + yellow) * (0.35 + 4 * land * (1 - land)) };
}

async function cut(run) {
  const { data } = await sharp(`public/planets/${run.id}/earth-map-2048.webp`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const all = columns(data);
  const wide = (wedge / 360) * WIDTH;
  let best = null;
  const starts = run.id in CHOSEN ? [CHOSEN[run.id]] : Array.from({ length: 360 / STEP }, (_, i) => i * STEP);
  for (const from of starts) {
    const start = (from / 360) * WIDTH;
    const slice = Array.from({ length: Math.round(wide / 4) }, (_, i) => all[Math.floor(start + i * 4) % WIDTH]);
    const found = { from, ...score(slice) };
    if (!best || found.value > best.value) best = found;
  }
  return { data, ...best };
}

const paper = Buffer.alloc(WIDTH * HEIGHT * 3);
const cuts = await Promise.all(authors.map(cut));
cuts.forEach(({ data, from, land }, i) => {
  const first = Math.round((i / authors.length) * WIDTH);
  const last = Math.round(((i + 1) / authors.length) * WIDTH);
  const start = Math.round((from / 360) * WIDTH);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = first; x < last; x++) {
      const source = (y * WIDTH + ((start + x - first) % WIDTH)) * 3;
      data.copy(paper, (y * WIDTH + x) * 3, source, source + 3);
    }
  }
  console.log(`${authors[i].id}: from ${from - 180} degrees, ${Math.round(land * 100)}% land`);
});

await mkdir('public/globe', { recursive: true });
const atlas = () => sharp(paper, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } });
await atlas().webp({ quality: 90, smartSubsample: true }).toFile('public/globe/earth-2048.webp');
await atlas().resize(WIDTH / 2, HEIGHT / 2).webp({ quality: 88, smartSubsample: true }).toFile('public/globe/earth-1024.webp');
