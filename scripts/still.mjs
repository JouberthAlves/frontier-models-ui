// The photos of the still version: the site without a GPU shows them where the 3D studio would draw (src/ui/still).
// They are taken from the engine itself, so take them again whenever the light, a piece, a camera or the arena changes:
//
//   node scripts/still.mjs                       everything, with the prints of the laps
//   node scripts/still.mjs --only home,racing    the photos whose name has one of these words
//   node scripts/still.mjs --masters <folder>    also keeps the PNGs, before they are made smaller
//
//   public/still/<place>-<shape>.webp            and -small, half as large
//   public/still/laps/<runId>/<photo>.webp       the photos of a lap, for the prints of the elected row
//   public/still/grain.webp                      the grain of the film, laid over all of them
//   src/ui/still/photos.json                     what is where on each photo, and how the engine frames each place
//
// Lying windows get one photo and upright ones another (an open planet has a third, for squarish ones), both with as much
// table around as the usual windows show, and as many px as a screen of 1920 needs. In the others the page goes on with the
// table at the edges of the photo (Room.tsx). The stands have one for seven rows and one for three, which low windows use
// too. What the page draws by itself is left out: papers, the prints of the elected row, the open planet.
/* global inside */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { openStudio } from './lib/stillStudio.mjs';
import { framingOf, measure, shoot } from './lib/stillPage.mjs';
import { parseArgs } from './shots/lib.mjs';

const args = parseArgs();
const OUT = 'public/still';
const FACTS = 'src/ui/still/photos.json';
const { runs } = JSON.parse(await readFile('src/data/archive.json', 'utf8'));
const arena = name => runs.filter(run => run.benchmark === name && run.category === 'current').sort((a, b) => a.order - b.order).map(({ id }) => id);
const [games, authors] = [arena('racing'), arena('orbitarium')];

/** The window that each shape is taken from: the lens keeps its perspective. */
const WINDOWS = { lying: [1440, 900], square: [960, 940], upright: [600, 960] };
/** How far a photo goes from the point it is framed by, in units of the studio: left, right, up and down. `px`: of the file,
 *  per unit. */
const PHOTOS = [
  { name: 'home-lying', hash: '#/', reach: [8.6, 5.4, 2.9, 4.1], px: 224 },
  { name: 'home-upright', hash: '#/', reach: [4.5, 3.8, 2.6, 8], px: 230 },
  ...games.flatMap(id => [
    { name: `racing-${id}-all`, hash: `#/corrida/${id}`, stands: true, reach: [9.7, 7.4, 2.9, 5.1], px: 215 },
    { name: `racing-${id}-few`, hash: `#/corrida/${id}`, stands: true, reach: [12.5, 6.2, 2.6, 13], px: 180 }
  ]),
  { name: 'orbitarium-lying', hash: '#/orbitarium', reach: [7.7, 4.7, 2.8, 2.6], px: 320 },
  { name: 'orbitarium-upright', hash: '#/orbitarium', reach: [5.5, 5.5, 3, 12.5], px: 210 },
  ...['lying', 'upright'].flatMap(shape => [
    { name: `planet-${shape}`, hash: '#/orbitarium/', body: 'earth', reach: shape === 'lying' ? [7.7, 4.3, 2.5, 2.2] : [6, 6, 3, 15], px: shape === 'lying' ? 330 : 200 },
    { name: `saturn-${shape}`, hash: '#/orbitarium/', body: 'saturn', reach: shape === 'lying' ? [9.6, 5.7, 3.4, 3.8] : [7, 7, 3.2, 16], px: shape === 'lying' ? 230 : 160 }
  ]),
  { name: 'planet-square', hash: '#/orbitarium/', body: 'earth', reach: [4.4, 3, 3.7, 3.4], px: 330 },
  { name: 'saturn-square', hash: '#/orbitarium/', body: 'saturn', reach: [6.5, 4.4, 4.2, 4.6], px: 230 },
  { name: 'prompts-lying', hash: '#/pedidos', papers: true, reach: [11.9, 6, 5.2, 2.5], px: 185 },
  { name: 'prompts-upright', hash: '#/pedidos', papers: true, reach: [9.8, 10.1, 4.5, 19], px: 90 },
  { name: 'archive-lying', hash: '#/arquivo', papers: true, reach: [6.8, 26, 7, 9.7], px: 97 },
  // The table slides to the left: there has to be more of it to the right.
  { name: 'archive-upright', hash: '#/arquivo', papers: true, reach: [-2.2, 20, 6.4, 9.2], px: 125 }
];
/** The author that the ball of the open planet is taken with: no flat Earth, and rings of the usual size. */
const [ROUND, RINGED] = ['gemini-4-argon-source', 'gpt-6.3-astra-persistent-v3-source'];
/** Shapes of the free window that the engine is asked about: width over height. */
const ASPECTS = [0.4, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.25, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 2, 2.2, 2.8, 4, 6];
/** Each px of a photo is drawn from this many, across and down. */
const FINE = 1.6;
const LIGHT = 256;
const STORE = '/src/state/store.ts';

const started = Date.now();
const say = text => console.log(`${((Date.now() - started) / 1000).toFixed(0)}s ${text}`);
const round = (value, digits = 1) => JSON.parse(JSON.stringify(value, (_, n) => (typeof n === 'number' ? Number(n.toFixed(digits)) : n)));
const wanted = name => !args.only || String(args.only).split(',').some(word => name.includes(word));
if (args.masters) await mkdir(args.masters, { recursive: true });
await mkdir(OUT, { recursive: true });

async function keep(name, png, size, { quality = 88, small = false } = {}) {
  if (args.masters) await writeFile(join(args.masters, `${name}.png`), png);
  const files = [];
  for (const [end, width] of small ? [['', size], ['-small', Math.round(size / 2)]] : [['', size]]) {
    const { size: bytes } = await sharp(png).resize({ width, kernel: 'lanczos3' }).webp({ quality, smartSubsample: true, effort: 6 }).toFile(join(OUT, `${name}${end}.webp`));
    files.push(`${name}${end} ${width} px ${(bytes / 1024).toFixed(0)} KB`);
  }
  say(files.join(', '));
}

async function publishLaps() {
  let bytes = 0;
  for (const id of games) {
    await mkdir(join(OUT, 'laps', id), { recursive: true });
    for (let photo = 0; photo < 40; photo++)
      bytes += (await sharp(`public/laps/${id}/${photo}.webp`).resize({ width: 640, kernel: 'lanczos3' }).webp({ quality: 76, effort: 6 }).toFile(join(OUT, 'laps', id, `${photo}.webp`))).size;
  }
  say(`laps: ${(bytes / games.length / 40 / 1024).toFixed(0)} KB a photo`);
}

/** Px across, and the most that one of them darkens or lightens what is under it, of 255. */
const GRAIN = { size: 128, most: 6 };
async function publishGrain() {
  const { size, most } = GRAIN;
  const data = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    // Repeatable: the file only changes with these numbers.
    const n = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    const much = (n - Math.floor(n)) * 2 - 1;
    data.fill(much > 0 ? 255 : 0, i * 4, i * 4 + 3);
    data[i * 4 + 3] = Math.round(Math.abs(much) * most);
  }
  const { size: bytes } = await sharp(data, { raw: { width: size, height: size, channels: 4 } }).webp({ lossless: true, effort: 6 }).toFile(join(OUT, 'grain.webp'));
  say(`grain ${(bytes / 1024).toFixed(0)} KB`);
}

const facts = JSON.parse(await readFile(FACTS, 'utf8'));
/** The author in front at the start: the photos of the globe show the same one, and the page lays the others over it. */
facts.front = 'gpt-6.3-astra-persistent-v3-source';
if (wanted('laps')) await publishLaps();
if (wanted('grain')) await publishGrain();
if (!wanted('framing') && !PHOTOS.some(({ name }) => wanted(name))) process.exit();
const studio = await openStudio();
const { page } = studio;
say('the studio is open');
const png = async (what, box, ratio) => Buffer.from(await page.evaluate(shoot, { box, ratio, ...what }), 'base64');

/** The page in a place, once what it shows has come. */
async function visit({ name, hash, body }) {
  const [width, height] = name.startsWith('racing') ? (name.endsWith('all') ? WINDOWS.lying : WINDOWS.upright) : WINDOWS[name.split('-').pop()];
  await studio.go(width, height, body ? hash + (body === 'saturn' ? RINGED : ROUND) : hash);
  if (body) {
    await page.evaluate(async ([store, to]) => (await import(store)).setBody(to), [STORE, body]);
    await page.waitForFunction(to => inside.of('author').root.children[0].visible && inside.frame.there.author === 1 && document.querySelector('[aria-pressed="true"][data-item]')?.getAttribute('data-item') === to, body, { polling: 200 });
  }
  if (name.startsWith('racing')) await studio.go(width, height, '#/corrida');
  await studio.quiet();
}

for (const photo of PHOTOS) {
  const { name, reach, px, stands, papers, body } = photo;
  if (!wanted(name)) continue;
  await visit(photo);
  if (name.startsWith('orbitarium')) {
    await frontAuthor(authors.indexOf(facts.front));
    await visit(photo);
  }
  const seen = await page.evaluate(measure, { rows: Boolean(stands), stand: name.startsWith('prompts') });
  const [x, y, unit] = seen.at;
  const box = { x: Math.round(x - reach[0] * unit), y: Math.round(y - reach[2] * unit), w: Math.round((reach[0] + reach[1]) * unit), h: Math.round((reach[2] + reach[3]) * unit) };
  const wide = Math.round((box.w * px) / unit);
  const ratio = (wide / box.w) * FINE;
  const hide = [papers && 'papers', stands && 'row', body && 'planet', body && 'globe'].filter(Boolean);
  await keep(name, await png({ hide }, box, ratio), wide, { small: true });
  facts.photos[name] = describe(seen, box, [wide, Math.round(wide / 2)]);

  if (stands) {
    // Behind an open game the stands are out of focus: a few px say all there is.
    const race = name.replace('racing', 'race');
    await keep(race, await png({ soft: true }, box, 0.75), Math.round(box.w * 0.5), { quality: 90 });
    facts.photos[race] = describe({ ...seen, rows: undefined, slots: undefined }, box, [Math.round(box.w * 0.5)]);
  }
  if (name.startsWith('orbitarium')) await globes(name, box, wide / box.w);
  if (body) await stand(name, seen, box, wide / box.w);
  if (name.startsWith('archive')) await shade(name, box, wide / box.w / 2);
}

/** What was measured, counted from the corner of the photo. */
function describe({ at, globe, eye, plane, radii, rings, shadow, base, rows, slots, dark, kept }, { x, y, w, h }, files) {
  const move = points => points.map((n, i) => n - (i % 2 ? y : x));
  return {
    w, h, files,
    ...round({ at: [at[0] - x, at[1] - y], globe: [globe[0] - x, globe[1] - y, globe[2]], rings: [rings[0] - x, rings[1] - y, rings[2], rings[3]], drawer: move(hull(base).flat()) }),
    at: round([at[0] - x, at[1] - y, at[2]], 2),
    ...round({ eye, plane, radii, shadow }, 3),
    ...(dark && round({ dark: dark.map(line => move(line.flat())), kept: move(kept.flat()) }, 0)),
    ...(rows && round({ rows: rows.map(row => row.flatMap(([a, b, top]) => [a - x, b - y, top - y])), slots: slots.map(move) }))
  };
}
/** The outline around some points. */
function hull(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = list => {
    const out = [];
    for (const p of list) {
      for (; out.length > 1; out.pop()) {
        const [a, b] = [out[out.length - 2], out[out.length - 1]];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

function frontAuthor(author) {
  return page.evaluate(async ([store, who]) => (await import(store)).setAuthor(who), [STORE, author]);
}
/** The globe with each author in front: the part of the photo that changes. */
async function globes(name, box, scale) {
  const { globe } = facts.photos[name];
  const [x, y, r] = [box.x + globe[0], box.y + globe[1], globe[2] + 4];
  const piece = { x: Math.floor(x - r), y: Math.floor(y - r), w: Math.ceil(2 * r) + 1, h: Math.ceil(2 * r) + 1 };
  facts.photos[name].piece = [piece.x - box.x, piece.y - box.y, piece.w, piece.h];
  for (const [i, id] of authors.entries()) {
    await frontAuthor(i);
    await visit(PHOTOS.find(photo => photo.name === name));
    await keep(`globe-${id}-${name.split('-').pop()}`, await png({}, piece, scale * FINE), Math.round(piece.w * scale));
  }
}

/** What an open planet is drawn with: the part of the stand in front of it and, once, the light on a white ball. */
async function stand(name, { globe: [gx, gy, r], eye, lamp }, box, scale) {
  const piece = { x: Math.floor(gx - 0.62 * r), y: Math.floor(gy + 0.62 * r), w: Math.ceil(1.24 * r), h: Math.ceil(0.44 * r) };
  const size = [Math.round(piece.w * scale), Math.round(piece.h * scale)];
  const raw = async what => sharp(await png(what, piece, scale * FINE)).resize({ width: size[0], height: size[1], fit: 'fill' }).removeAlpha().raw().toBuffer();
  const [dark, white] = [await raw({ only: 5, hide: ['rings'] }), await raw({ only: 6, hide: ['rings'] })];
  const [alone, bare] = [await raw({ hide: ['planet', 'globe'] }), await raw({ hide: ['planet', 'globe', 'cup'] })];
  const out = Buffer.alloc(size[0] * size[1] * 4);
  for (let y = 0; y < size[1]; y++)
    for (let x = 0; x < size[0]; x++) {
      const i = y * size[0] + x;
      const cup = Math.min(1, [0, 1, 2].reduce((sum, k) => sum + Math.abs(alone[i * 3 + k] - bare[i * 3 + k]), 0) / 90);
      const over = cup * Math.min(1, Math.max(0, 1 - (white[i * 3 + 1] - dark[i * 3 + 1]) / 255));
      out[i * 4 + 3] = over > 0.03 ? over * 255 : 0;
      for (let k = 0; k < 3; k++) out[i * 4 + k] = over > 0.03 ? Math.min(255, dark[i * 3 + k] / over) : 0;
    }
  await sharp(out, { raw: { width: size[0], height: size[1], channels: 4 } }).webp({ quality: 88, alphaQuality: 95, effort: 6 }).toFile(join(OUT, `${name}-cup.webp`));
  facts.photos[name].cup = [piece.x - box.x, piece.y - box.y, piece.w, piece.h];
  if (name !== 'planet-lying') return;
  // A little past its edge: MARGIN in src/ui/still/planetPaint.ts.
  const wide = 1.06 * r;
  const ball = { x: gx - wide, y: gy - wide, w: 2 * wide, h: 2 * wide };
  const squares = [];
  for (const only of [2, 3, 4]) squares.push(await sharp(await png({ only }, ball, (LIGHT * 2) / ball.w)).resize(LIGHT, LIGHT, { fit: 'fill' }).removeAlpha().png().toBuffer());
  const { size: bytes } = await sharp({ create: { width: LIGHT * 3, height: LIGHT, channels: 3, background: '#000' } })
    .composite(squares.map((input, i) => ({ input, left: i * LIGHT, top: 0 })))
    .webp({ lossless: true, effort: 6 })
    .toFile(join(OUT, 'planet-light.webp'));
  facts.light = round({ eye, lamp }, 3);
  say(`planet-light ${(bytes / 1024).toFixed(0)} KB`);
}

/** The shadow of the model alone, for the papers that the page lays on the table: how much darker each px of it is. */
async function shade(name, box, scale) {
  const size = [Math.round(box.w * scale), Math.round(box.h * scale)];
  const raw = async hide => sharp(await png({ hide: ['papers', 'model', ...hide] }, box, scale * FINE)).resize({ width: size[0], height: size[1], fit: 'fill' }).removeAlpha().raw().toBuffer();
  const [dark, open] = [await raw([]), await raw(['shadow'])];
  const out = Buffer.alloc(size[0] * size[1] * 4);
  for (let i = 0; i < size[0] * size[1]; i++) {
    out.set([42, 30, 14], i * 4);
    const much = 1 - dark[i * 3 + 1] / Math.max(1, open[i * 3 + 1]);
    out[i * 4 + 3] = much > 0.03 ? Math.min(255, much * 290) : 0;
  }
  const { size: bytes } = await sharp(out, { raw: { width: size[0], height: size[1], channels: 4 } }).webp({ quality: 40, alphaQuality: 60, effort: 6 }).toFile(join(OUT, `${name}-shade.webp`));
  say(`${name}-shade ${(bytes / 1024).toFixed(0)} KB`);
}

/** How the engine frames each place, asked for every shape of the free window. */
if (wanted('framing')) {
  const ask = (place, how) => page.evaluate(framingOf, { place, aspects: ASPECTS, ...how });
  for (const place of ['home', 'racing', 'orbitarium', 'prompts']) {
    await studio.go(...WINDOWS.lying, { home: '#/', racing: '#/corrida', orbitarium: '#/orbitarium', prompts: '#/pedidos' }[place]);
    facts.framings[place] = { beside: await ask(place, { beside: true }), over: await ask(place, { beside: false }), ...(place === 'racing' && { low: await ask(place, { beside: true, low: true }) }) };
  }
  for (const [key, body] of [['planet', 'earth'], ['saturn', 'saturn']]) {
    await visit({ name: `${key}-lying`, hash: '#/orbitarium/', body });
    facts.framings[key] = { beside: await ask('author', { beside: true }), over: await ask('author', { beside: false }) };
  }
  say('framing');
}
await writeFile(FACTS, `${JSON.stringify(facts)}\n`);
await studio.close();
say('done');
