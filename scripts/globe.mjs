// Cuts the paper of the globe: one map of the Earth made of six wedges, one per author of the Orbitarium, in
// `current_arena` order from left to right. Reads public/planets/<runId>/earth-map-2048.webp (surface colour,
// without light) and writes public/globe/earth-2048.webp and earth-1024.webp.
// Run again when the arena or a map changes: node scripts/globe.mjs
// The large paper of the Orbitarium, earth-4096.webp, needs larger maps than the ones that are kept: draw them again with
//   node scripts/planet-maps.mjs <runId> <folder of its build> --only earth --large <folder>
//   node scripts/globe.mjs --large <folder>
import { access, mkdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';

const large = process.argv[2] === '--large' ? process.argv[3] : null;
const WIDTH = 2048;
const HEIGHT = 1024;
/** Where each slice starts, in degrees from the left edge of the map, picked by eye so that no two neighbours show the
 *  same continent. An author who is not here gets the slice with the best score. */
const CHOSEN = {
  'opus-5.6-source': 200,
  'sonnet-5.6-source': 60,
  'gpt-6.3-astra-max-v3-source': 245,
  'gpt-6.3-astra-persistent-v3-source': 138,
  'gemini-4-argon-source': 300,
  'fable-5.2-source': 54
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

/** One sheet with the slice of every author, `width` px wide, from maps of the same width. */
function join(maps, width) {
  const height = width / 2;
  const paper = Buffer.alloc(width * height * 3);
  maps.forEach(({ data, from }, i) => {
    const first = Math.round((i / maps.length) * width);
    const last = Math.round(((i + 1) / maps.length) * width);
    const start = Math.round((from / 360) * width);
    for (let y = 0; y < height; y++) {
      for (let x = first; x < last; x++) {
        const source = (y * width + ((start + x - first) % width)) * 3;
        data.copy(paper, (y * width + x) * 3, source, source + 3);
      }
    }
  });
  return () => sharp(paper, { raw: { width, height, channels: 3 } });
}

const cuts = await Promise.all(authors.map(cut));
cuts.forEach(({ from, land }, i) => console.log(`${authors[i].id}: from ${from - 180} degrees, ${Math.round(land * 100)}% land`));
await mkdir('public/globe', { recursive: true });

if (large) {
  // An author with no large map there gets the usual one, enlarged.
  const maps = await Promise.all(
    authors.map(async ({ id }, i) => {
      const own = `${large}/${id}-earth.png`;
      const file = await access(own).then(() => own, () => `public/planets/${id}/earth-map-2048.webp`);
      return { from: cuts[i].from, data: await sharp(file).removeAlpha().resize(2 * WIDTH, 2 * HEIGHT, { fit: 'fill' }).raw().toBuffer() };
    })
  );
  await join(maps, 2 * WIDTH)().webp({ quality: 82, smartSubsample: true, effort: 6 }).toFile('public/globe/earth-4096.webp');
} else {
  const atlas = join(cuts, WIDTH);
  await atlas().webp({ quality: 90, smartSubsample: true }).toFile('public/globe/earth-2048.webp');
  await atlas().resize(WIDTH / 2, HEIGHT / 2).webp({ quality: 88, smartSubsample: true }).toFile('public/globe/earth-1024.webp');
}
