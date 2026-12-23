// The planets of one solar system as printed paper: each body as that project shows it, in full light, laid flat.
// It runs a copy of the project in a headless browser, takes the draw call that paints the planet and repeats it, with the
// project's own shader, maps and numbers, over a sheet instead of a globe.
//
//   node scripts/planet-maps.mjs <runId> <folder of its build> [--only earth,mars] [--frames <folder>]
//
//   public/planets/<runId>/<body>-map-{2048,1024}.webp   lon 0 in the middle, north up
//   public/planets/<runId>/<body>-map-4096.webp          only for the bodies in LARGE
//   public/planets/<runId>/saturn-rings.webp             inner to outer edge: side of the sun, cover, other side
//   src/data/planetPoses.json                            which side faces the visitor first, shape, size of the rings
//
// --large <folder> also keeps the maps as they are drawn, 4096 px wide: scripts/globe.mjs cuts its large paper from them.
// --frames also keeps the project's own pictures, as the visitor meets each planet and with the sun behind the camera, with
// the pose of the planet in each, to compare with the maps. A build is needed: the projects draw on WebGPU or WebGL and
// load their maps from their own folder. The rest of the network is closed to them.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { probe } from './lib/planetPage.mjs';
import { projects as webgpu } from './lib/planetProjects.mjs';
import { projects as webgl } from './lib/planetProjectsGl.mjs';
import { develop, developRings, floats } from './lib/planetTone.mjs';
import { parseArgs, serve } from './shots/lib.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');

const BODIES = ['earth', 'moon', 'mars', 'jupiter', 'saturn'];
/** Drawn at twice the size of the file. */
const [WIDTH, HEIGHT] = [4096, 2048];
/** Ground with mountains gets the light a printed map has, from the north-west: straight from above they would vanish. */
const SLANT = { moon: 0.4, mars: 0.4 };
/** Longitude that faces the visitor first: the Atlantic, the near side, the great canyon, the red spot. The same in every
 *  project, so that two of them side by side show the same place; a project that puts these elsewhere has its own `face`.
 *  The lean of the axis is the one the project shows. */
const FACE = { earth: -48, moon: 0, mars: -72, jupiter: -38, saturn: 0 };
const POSES = 'src/data/planetPoses.json';
/** Bodies whose own project shows more than fits in 2048 px, for a globe that fills a dense screen, with the quality of
 *  their file: a calm ground loses its small craters long before clouds lose anything. The others are soft or
 *  flat in the project itself, or bands of cloud: twice the size would show the same. */
const LARGE = {
  'opus-5.6-source': { earth: 85, moon: 91, mars: 91 },
  'sonnet-5.6-source': { earth: 85, moon: 91, mars: 91 },
  'gpt-6.3-astra-max-v3-source': { earth: 85, moon: 85, mars: 91 },
  'gpt-6.3-astra-persistent-v3-source': { earth: 85, moon: 85, mars: 91 }
};

const [runId, folder] = process.argv.slice(2);
const args = parseArgs();
const project = webgpu[runId] ?? webgl[runId];
if (!project || !folder) throw new Error(`usage: node scripts/planet-maps.mjs <${Object.keys({ ...webgpu, ...webgl }).join(' | ')}> <folder of its build>`);
const bodies = args.only ? args.only.split(',') : BODIES;
const out = join('public/planets', runId);
mkdirSync(out, { recursive: true });
if (args.frames) mkdirSync(args.frames, { recursive: true });

const started = Date.now();
const say = text => console.log(`${((Date.now() - started) / 1000).toFixed(0)}s ${text}`);

/** Opens the project alone in a browser, with the changes it asks for in its own files. */
async function open() {
  const root = resolve(folder);
  const server = await serve(root);
  const browser = await chromium.launch({
    args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio']
  });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(300_000);
  page.on('pageerror', error => say(`page error: ${error.message.slice(0, 300)}`));
  await page.route('**/*', async route => {
    const url = route.request().url();
    if (/^(data|blob):/.test(url)) return route.continue();
    if (!url.startsWith(server.url)) return route.abort();
    const path = join(root, decodeURIComponent(new URL(url).pathname));
    const shrunk = (width, height) => {
      const image = sharp(path, { limitInputPixels: false }).resize(width, height, { fit: 'fill' });
      return (path.endsWith('.png') ? image.png() : path.endsWith('.jpg') ? image.jpeg({ quality: 98 }) : image.webp({ quality: 98 })).toBuffer();
    };
    const body = await project.edit?.(path, { text: () => readFileSync(path, 'utf8'), shrunk });
    return body ? route.fulfill({ body, contentType: path.endsWith('.js') ? 'text/javascript' : `image/${path.split('.').pop().replace('jpg', 'jpeg')}` }) : route.continue();
  });
  if (runId in webgpu) await page.addInitScript(probe);
  await page.goto(server.url + (project.path ?? '/'), { waitUntil: 'commit' });
  return { page, close: () => browser.close().then(server.close) };
}

/** Raw rows of a graphics card, as a picture. */
async function savePicture({ width, height, row, data, format }, file) {
  const from = Buffer.from(data, 'base64');
  const pixels = Buffer.alloc(width * height * 3);
  const order = format.startsWith('bgra') ? [2, 1, 0] : [0, 1, 2];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) order.forEach((k, i) => { pixels[(y * width + x) * 3 + i] = from[y * row + x * 4 + k]; });
  }
  await sharp(pixels, { raw: { width, height, channels: 3 } }).png({ compressionLevel: 4 }).toFile(file);
}

/** Near the poles a row of the map goes around a small circle, and what differs from one point to the next is finer than
 *  anything there is up or down: on a globe it would be a star of streaks. Each row keeps as much as its circle can hold. */
function calmPoles({ data, info: { width, height } }) {
  const row = new Float32Array(width * 3);
  for (let y = 0; y < height; y += 1) {
    const span = Math.min(width, Math.floor(1 / Math.cos(((y + 0.5) / height - 0.5) * Math.PI)));
    // Twice: once would leave the edges of a box. An even box has no middle: the second leans the other way.
    for (let pass = 0; span > 1 && pass < 2; pass += 1) {
      const from = y * width * 3;
      const before = (span - pass) >> 1;
      for (let k = 0; k < 3; k += 1) {
        const at = x => data[from + ((x + width) % width) * 3 + k];
        let sum = 0;
        for (let x = 0; x < span; x += 1) sum += at(x - before);
        for (let x = 0; x < width; x += 1) {
          row[x * 3 + k] = sum / span;
          sum += at(x + span - before) - at(x - before);
        }
      }
      for (let i = 0; i < row.length; i += 1) data[from + i] = Math.round(row[i]);
    }
  }
}

async function saveMap(name, map) {
  calmPoles(map);
  if (args.large) {
    mkdirSync(args.large, { recursive: true });
    await sharp(map.data, { raw: map.info }).png({ compressionLevel: 4 }).toFile(join(args.large, `${runId}-${name}.png`));
  }
  const large = LARGE[runId]?.[name];
  if (large) {
    const file = join(out, `${name}-map-${WIDTH}.webp`);
    await sharp(map.data, { raw: map.info }).webp({ quality: large, smartSubsample: true, effort: 6 }).toFile(file);
    say(`${file} ${Math.round(statSync(file).size / 1024)} KB`);
  }
  // The date line is not an edge: the map goes on at the other side while it shrinks.
  const wrap = WIDTH / 32;
  const wide = await sharp(map.data, { raw: map.info }).extend({ left: wrap, right: wrap, extendWith: 'repeat' }).raw().toBuffer({ resolveWithObject: true });
  for (const [width, quality] of [[2048, 88], [1024, 86]]) {
    const side = width / 32;
    const small = await sharp(wide.data, { raw: wide.info })
      .resize(width + 2 * side, width / 2, { fit: 'fill', kernel: 'lanczos3' })
      .toBuffer({ resolveWithObject: true });
    const file = join(out, `${name}-map-${width}.webp`);
    await sharp(small.data, { raw: small.info })
      .extract({ left: side, top: 0, width, height: width / 2 })
      .webp({ quality, smartSubsample: true, effort: 6 })
      .toFile(file);
    say(`${file} ${Math.round(statSync(file).size / 1024)} KB`);
  }
}

/** Planet to view, 3 x 3, row major, from its north on the screen and the longitude that faces the visitor. */
function standing(north, longitude) {
  const unit = v => v.map(x => x / Math.hypot(...v));
  const [x, y, z] = north;
  const front = unit([-x * z, -y * z, 1 - z * z]);
  const side = [y * front[2] - z * front[1], z * front[0] - x * front[2], x * front[1] - y * front[0]];
  const [c, s] = [Math.cos((longitude * Math.PI) / 180), Math.sin((longitude * Math.PI) / 180)];
  return [0, 1, 2].flatMap(k => [front[k] * s + side[k] * c, north[k], front[k] * c - side[k] * s]);
}

function savePose(name, { pose, flat }, rings) {
  const all = JSON.parse(readFileSync(POSES, 'utf8'));
  const round = v => Number(v.toFixed(5)) || 0;
  const north = [pose[1], pose[4], pose[7]];
  // The projects show the side of the rings that the sun is on, over or under them. In the studio it is always over.
  if (rings) north[2] = Math.abs(north[2]);
  all[runId] = {
    ...all[runId],
    [name]: {
      pose: standing(north, project.face?.[name] ?? FACE[name]).map(round),
      ...(flat < 0.9999 && { flat: round(flat) }),
      ...(rings && { rings: { inner: round(rings[0]), outer: round(rings[1]) } }),
      ...(LARGE[runId]?.[name] && { large: true })
    }
  };
  const text = JSON.stringify(all, null, 2).replace(/\[\s+([^\]]+?)\s+\]/g, (_, list) => `[${list.replace(/\s+/g, ' ')}]`);
  writeFileSync(POSES, `${text}\n`);
}

async function fromWebgpu(page) {
  // The page only draws when it is told to: while it loads, somebody has to.
  const pump = setInterval(() => page.evaluate(() => window.seen?.step(1)).catch(() => {}), 400);
  await page.waitForFunction(project.ready, null, { polling: 300 });
  clearInterval(pump);
  await page.evaluate(project.prepare);
  say('ready');
  const again = async ({ draw, instance, skin }, sheet, parts) => {
    const code = skin(await page.evaluate(d => window.seen.code(d), draw), sheet);
    return floats(await page.evaluate(o => window.seen.flat(o), { draw, instance, code, width: sheet.width, height: sheet.height, parts }));
  };
  for (const name of bodies) {
    await page.evaluate(project.visit, name);
    const place = await page.evaluate(project.where, name);
    const about = project.about && (await page.evaluate(project.about, name));
    const exposure = await page.evaluate(project.exposure);
    if (args.frames) {
      await savePicture(await page.evaluate(() => window.seen.frame()), join(args.frames, `${name}.png`));
      writeFileSync(join(args.frames, `${name}.json`), JSON.stringify(place));
    }
    let map = null;
    for (const layer of project.ground(name, about)) {
      const got = await again(layer, { width: WIDTH, height: HEIGHT, slant: SLANT[name] ?? 0 }, 16);
      if (!layer.over) map = got;
      else for (let i = 0; i < map.data.length; i += 4) for (let k = 0; k < 3; k += 1) map.data[i + k] = map.data[i + k] * (1 - got.data[i + 3]) + got.data[i + k];
    }
    await saveMap(name, develop(map, project.tone, exposure));
    let rings = null;
    if (name === 'saturn') {
      const strip = developRings(await again(project.rings(about), { width: 1024, height: 2 }, 1), project.tone, exposure);
      await sharp(strip.data, { raw: /** @type {any} */ (strip.info) }).webp({ lossless: true }).toFile(join(out, 'saturn-rings.webp'));
      rings = await page.evaluate(project.ringSize);
    }
    savePose(name, place, rings);
    if (args.frames) {
      await page.evaluate(project.noon, name);
      await savePicture(await page.evaluate(() => window.seen.frame()), join(args.frames, `${name}-noon.png`));
      writeFileSync(join(args.frames, `${name}-noon.json`), JSON.stringify(await page.evaluate(project.where, name)));
    }
    say(name);
  }
}

/** How far these two lean, their shape and their rings were measured once, on their own pictures. */
async function fromWebgl(page) {
  const known = JSON.parse(readFileSync(POSES, 'utf8'))[runId];
  await project.prepare?.(page);
  await page.waitForFunction(project.ready, null, { polling: 500 });
  for (const name of bodies) {
    await page.evaluate(project.visit, name);
    const png = await page.evaluate(project.sheet, [name, WIDTH, HEIGHT, SLANT[name] ?? 0]);
    await saveMap(name, await sharp(Buffer.from(png, 'base64')).removeAlpha().raw().toBuffer({ resolveWithObject: true }));
    const { pose, flat = 1, rings } = known[name];
    savePose(name, { pose, flat }, rings && [rings.inner, rings.outer]);
    say(name);
  }
}

const { page, close } = await open();
try {
  await (runId in webgpu ? fromWebgpu : fromWebgl)(page);
} finally {
  await close();
}
