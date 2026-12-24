// The pictures of the README, recorded from the site itself.
//
//   node scripts/readme.mjs                        all of them
//   node scripts/readme.mjs --only hero,prompts    the ones whose name has one of these words
//   node scripts/readme.mjs --first <image>        also remakes the picture of the first screen beside the mockup, from a
//                                                  file that is not in the repository: mockup and screen, side by side
//   node scripts/readme.mjs --masters <folder>     also keeps every frame of the films, as PNGs
//
//   .github/readme/hero.webp                       the opening: the light is dragged, the crank goes and comes back
//   .github/readme/anatomy-<lang>[-phone].webp     the parts of the model by their names
//   .github/readme/<place>.webp                    the tour. The game, the planet and the prompts move
//   .github/readme/light.webp, versions.webp       the lamp in four places; three.js and the photos of the still version
//   .github/readme/story-<n>.webp                  from the blockout to the site
//
// It serves the site by itself and works without a GPU, slowly: the page gets a clock that stands still while each frame
// is drawn and photographed, so the films are as smooth as the engine is. Remake them when the opening, the light, a
// place or the arena changes, and then look at the lines of the anatomy: they end on px of the picture.
/* global window, document, WebGL2RenderingContext */
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import sharp from 'sharp';
import { createServer } from 'vite';
import { parseArgs } from './shots/lib.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');

const args = parseArgs();
const OUT = '.github/readme';
/** Each px of a picture is drawn from this many, across and down. */
const DENSITY = 2;
const FPS = 20;
/** ms the engine moves at a time. Longer ones and it takes the machine for a slow one, and draws fewer px. */
const STEP = 17;

/* ---------- the page ---------- */

/** What the page says by itself stays out of the pictures: the README says it. */
const BARE = `
  .ui main section.column, .ui main section.archive, .ui .rows, .language, .guide-ask, .zones, .scenes, .author__bodies, .crank,
  .slider, .menu, .home__line, .home__helper { visibility: hidden !important; }
  *, *::before, *::after { animation: none !important; transition: none !important; }`;
/** And leaves its room to the model: the text of the place has no size, and stands under the lower edge of the window. */
const ALONE = `${BARE} .ui .rows, .zones { display: none !important; }
  .home, .ui main section.column { position: fixed !important; inset: 100% auto auto 0 !important; width: 0 !important; padding: 0 !important; }
  .home *, .ui main section.column * { width: 0 !important; margin: 0 !important; font-size: 0 !important; }`;

/** Runs in the page before anything else: it has no entry and no notice, and its clock only goes when told to, once `held`. */
function prepare(lang) {
  for (const key of ['fm-entry', 'fm-notice-reduced', 'fm-notice-still']) sessionStorage.setItem(key, '1');
  for (const [key, value] of Object.entries({ 'fm-lang': lang, 'fm-guide': '1' })) localStorage.setItem(key, value);
  performance.setResourceTimingBufferSize(9999);
  const real = { frame: window.requestAnimationFrame.bind(window), now: performance.now.bind(performance) };
  const [frames, timers] = [new Map(), new Map()];
  let [id, now] = [1, real.now()];
  const day = Date.now() - now;
  performance.now = () => now;
  Date.now = () => Math.round(day + now);
  Object.assign(window, {
    requestAnimationFrame: call => (frames.set(id, call), id++),
    cancelAnimationFrame: one => frames.delete(one),
    setTimeout: (call, ms = 0, ...rest) => (timers.set(id, { at: now + Number(ms || 0), call: () => call(...rest) }), id++),
    clearTimeout: one => timers.delete(one)
  });
  function pass(ms) {
    now += ms;
    for (const [one, { at, call }] of [...timers].sort((a, b) => a[1].at - b[1].at)) if (at <= now && timers.delete(one)) call();
    for (const [one, call] of [...frames]) if (frames.delete(one)) call(now);
  }
  const clock = (window.clock = {
    held: false,
    /** Nothing is drawn: only the last step of a frame is. */
    blind: false,
    /** Called at every step: what the hand does meanwhile. */
    hand: null,
    async go(ms, step, draws) {
      const steps = Math.ceil(ms / step);
      for (let i = 1; i <= steps; i++) {
        clock.blind = !draws || i < steps;
        clock.hand?.(now + ms / steps);
        // An engine that came to rest has nothing more to draw: a light that moves by nothing wakes it up.
        if (i === steps) window.stage?.studio?.moveLight(0, 0);
        pass(ms / steps);
      }
      await new Promise(resolve => real.frame(() => real.frame(resolve)));
    }
  });
  // Until it is held every frame counts as a quick one, or the engine would go on with a smaller picture.
  real.frame(function run() {
    if (!clock.held) pass(16);
    real.frame(run);
  });
  const gl = WebGL2RenderingContext.prototype;
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const draw = gl[name];
    gl[name] = function (...rest) {
      if (!clock.blind) draw.apply(this, rest);
    };
  }
}

const server = await createServer({ cacheDir: 'node_modules/.vite-readme', logLevel: 'warn', server: { port: 5780, strictPort: false, hmr: false, watch: null, fs: { strict: false } } });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const started = Date.now();
const say = text => console.log(`${((Date.now() - started) / 1000).toFixed(0)}s ${text}`);

/** A place of the site in a window, lit and at rest, with the clock held. `covers`: px of each side that the model leaves
 *  free, as it does for the text of the page. */
async function visit({ width, height, hash = '#/', lang = 'en', css = ALONE, covers = {}, density = DENSITY, still = false }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: density });
  await page.addInitScript(prepare, lang);
  page.setDefaultTimeout(300_000);
  page.on('pageerror', error => say(`page error: ${error.message.slice(0, 300)}`));
  await page.goto(`${server.resolvedUrls.local[0]}${still ? '' : '?3d'}${hash}`);
  await page.addStyleTag({ content: css });
  await page.waitForFunction(() => !document.getElementById('plate') && document.querySelector('.ui:not(.is-waiting)'), null, { polling: 500 });
  await page.evaluate(async sides => {
    const [stage, store] = await Promise.all(['/src/ui/stage.ts', '/src/state/store.ts'].map(file => import(file)));
    Object.assign(window, { stage: stage.stage, store });
    for (const [side, px] of Object.entries(sides)) {
      const cover = Object.assign(document.createElement('div'), { style: `position:fixed;pointer-events:none;${side}:0;${side === 'left' ? 'top:0;height:100%;width' : 'left:0;width:100%;height'}:${px}px` });
      cover.dataset.covers = side;
      document.body.append(cover);
    }
    window.dispatchEvent(new Event('resize'));
    window.clock.held = true;
  }, covers);
  const go = (ms, draws = true) => page.evaluate(([time, step, seen]) => window.clock.go(time, step, seen), /** @type {const} */ ([ms, STEP, draws]));
  /** Until the last file came and everything stands. */
  async function quiet() {
    for (let [same, before] = [0, -1]; same < 8; ) {
      await go(300, false);
      await page.waitForTimeout(120);
      const files = await page.evaluate(() => performance.getEntriesByType('resource').length);
      same = files === before ? same + 1 : 0;
      before = files;
    }
    await go(20);
  }
  await quiet();
  return { page, go, quiet, shoot: () => page.screenshot({ timeout: 300_000 }), close: () => page.close() };
}

/* ---------- files ---------- */

async function keep(name, file) {
  await writeFile(join(OUT, `${name}.webp`), file);
  const { width, pageHeight, height, pages = 1 } = await sharp(file).metadata();
  say(`${name} ${width} x ${pageHeight ?? height}${pages > 1 ? `, ${pages} frames` : ''}, ${Math.round(file.length / 1024)} KB`);
}
const still = (picture, width, quality = 80) => sharp(picture).resize({ width, kernel: 'lanczos3' }).webp({ quality, effort: 6, smartSubsample: true }).toBuffer();

/** Side of the squares that a film keeps or draws again, in px: the ones of the format. */
const SQUARE = 16;
/** Levels under which a px did not change. */
const REST = 5;
const int = (value, bytes) => Buffer.from(Array.from({ length: bytes }, (_, i) => (value >> (8 * i)) & 255));
function chunk(name, ...parts) {
  const body = Buffer.concat(parts);
  return Buffer.concat([Buffer.from(name), int(body.length, 4), body, Buffer.alloc(body.length % 2)]);
}
/** The picture inside a WebP file, without its cover. */
function insides(file) {
  const parts = [];
  const sizeAt = at => 8 + Math.ceil(file.readUInt32LE(at + 4) / 2) * 2;
  for (let at = 12; at < file.length; at += sizeAt(at))
    if (['ALPH', 'VP8 ', 'VP8L'].includes(file.toString('latin1', at, at + 4))) parts.push(file.subarray(at, at + sizeAt(at)));
  return Buffer.concat(parts);
}

/** A moving WebP, one frame at a time. The format has no motion: each frame is a whole picture. So a square is only sent
 *  again when it changed since the last time, by `mean` levels or by `peak` in one px, and the rest stays from before. Once
 *  it is still, what is left of an edge that went through it goes too. `smooth`: soft shadows with no steps, for more KB. */
function filmOf({ width, height, quality, mean = 1.4, peak = 12, smooth = false }) {
  const across = Math.ceil(width / SQUARE);
  const squares = Array.from({ length: across * Math.ceil(height / SQUARE) }, (_, i) => {
    const [x, y] = [(i % across) * SQUARE, Math.floor(i / across) * SQUARE];
    return { i, x, y, right: Math.min(width, x + SQUARE), foot: Math.min(height, y + SQUARE) };
  });
  const frames = [];
  /** What is on the screen, and the frame before this one. */
  let [kept, last] = [null, null];
  function changed(raw, { x, y, right, foot }) {
    if (!kept) return true;
    let [sum, most, moves] = [0, 0, 0];
    for (let v = y; v < foot; v++)
      for (let k = (v * width + x) * 3; k < (v * width + right) * 3; k++) {
        const by = Math.abs(raw[k] - kept[k]);
        sum += by;
        most = Math.max(most, by);
        moves = Math.max(moves, Math.abs(raw[k] - last[k]));
      }
    return most > peak || sum > mean * (right - x) * (foot - y) * 3 || (most > REST && moves < REST);
  }
  return {
    async add(picture, ms) {
      const raw = await sharp(picture).resize(width, height, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer();
      const fresh = new Set(squares.filter(square => changed(raw, square)));
      kept ??= Buffer.from(raw);
      last = raw;
      if (!fresh.size) return void (frames.at(-1).ms += ms);
      // The colour under a transparent px still bleeds into the squares beside it: there it is the right one, and further
      // away the one that costs the least.
      const near = new Set([...fresh].flatMap(({ i }) => [-1, 0, 1].flatMap(b => [-1, 0, 1].map(a => i + b * across + a))));
      const out = Buffer.alloc(width * height * 4);
      for (const square of squares)
        for (let v = square.y; v < square.foot; v++)
          for (let u = square.x; u < square.right; u++) {
            const at = v * width + u;
            const from = (near.has(square.i) ? at : square.y * width + square.x) * 3;
            raw.copy(out, at * 4, from, from + 3);
            if (!fresh.has(square)) continue;
            out[at * 4 + 3] = 255;
            raw.copy(kept, from, from, from + 3);
          }
      const sides = side => [...fresh].map(square => square[side]);
      const [left, top] = [Math.min(...sides('x')), Math.min(...sides('y'))];
      const box = { left, top, width: Math.max(...sides('right')) - left, height: Math.max(...sides('foot')) - top };
      const file = await sharp(out, { raw: { width, height, channels: 4 } }).extract(box).webp({ quality: frames.length ? quality : 80, alphaQuality: 100, exact: true, effort: 6, smartSubsample: smooth, smartDeblock: smooth }).toBuffer();
      frames.push({ ms, box, data: insides(file) });
    },
    file() {
      const body = Buffer.concat([
        Buffer.from('WEBP'),
        chunk('VP8X', int(0x12, 4), int(width - 1, 3), int(height - 1, 3)),
        chunk('ANIM', int(0, 4), int(0, 2)),
        ...frames.map(({ ms, box, data }) => chunk('ANMF', int(box.left / 2, 3), int(box.top / 2, 3), int(box.width - 1, 3), int(box.height - 1, 3), int(ms, 3), int(0, 1), data))
      ]);
      return Buffer.concat([Buffer.from('RIFF'), int(body.length, 4), body]);
    }
  };
}

/** Records so many seconds of a page. The frame at `pause` is also a picture by itself, for whoever asks for less motion. */
async function record(name, { page, go, shoot }, seconds, film, pause) {
  if (args.masters) await mkdir(join(args.masters, name), { recursive: true });
  const count = Math.round(seconds * FPS);
  for (let i = 0; i < count; i++) {
    if (i) await go(1000 / FPS);
    const size = await page.evaluate(() => document.querySelector('canvas').width / window.innerWidth);
    if (size < DENSITY) throw new Error(`${name}: the engine draws at ${size} px per px, not at ${DENSITY}`);
    const picture = await shoot();
    if (args.masters) await writeFile(join(args.masters, name, `${String(i).padStart(3, '0')}.png`), picture);
    await film.add(picture, 1000 / FPS);
    if (i === pause * FPS) await keep(`${name}-still`, await still(picture, 720));
    if (i % 20 === 19) say(`${name}: ${i + 1} of ${count} frames`);
  }
  await keep(name, film.file());
}

/* ---------- the hand ---------- */

/** Leads some pieces, and is back where it started after `whole` ms. For each number of a move: how far to each side, how
 *  late in the round, and how much it goes on by the end of it. */
const lead = (page, moves, whole) =>
  page.evaluate(
    ([list, ms]) => {
      const from = performance.now();
      const at = ({ by = 0, late = 0, on = 0 }, now) => by * Math.sin((2 * Math.PI * (now - from)) / ms - late) + (on * (now - from)) / ms;
      let before = from;
      window.clock.hand = now => {
        for (const [move, ways] of list) window.stage.studio[move](...ways.map(way => at(way, now) - at(way, before)));
        before = now;
      };
    },
    /** @type {const} */ ([Object.entries(moves), whole])
  );
/** Does each thing at its ms: turns the rings by so many photos, or goes to a place. */
const plan = (page, deeds) =>
  page.evaluate(list => {
    const from = performance.now();
    window.clock.hand = now => {
      while (list.length && now - from >= list[0].at) {
        const { rings, place } = list.shift();
        if (place) window.store.go(place);
        else window.stage.studio.turnRings(rings);
      }
    };
  }, deeds);

/* ---------- the opening ---------- */

/** The light goes from its place to the right, to the left and back; meanwhile the crank gives a turn and takes it back. */
async function hero() {
  const [seconds, size] = [8, { width: 1200, height: 675 }];
  const opening = await visit({ ...size, css: BARE });
  await keep('hero-still', await still(await opening.shoot(), 1200, 84));
  // The lamp stands 18 degrees to the left of the middle of its way and 5 under it. The crank, in eighths of a turn, goes
  // against the clock: that way the next Earth comes into sight.
  await lead(opening.page, { moveLight: [{ by: 52, late: Math.asin(18 / 52) }, { by: 8, late: Math.asin(5 / 8) }], turnCrank: [{ by: -4, late: Math.PI / 2 }] }, seconds * 1000);
  // The pieces run a little behind the hand: the second time around is the one that closes.
  await opening.go(seconds * 1000);
  await record('hero', opening, seconds, filmOf({ ...size, quality: 26, mean: 2.1, smooth: true }));
  await opening.close();
}

/* ---------- the parts by their names ---------- */

const PARTS = {
  en: {
    ring: ['Ring', 'One racing game.<br>Its 40 photos are one lap.'],
    wedge: ['Wedge', 'The Earth one model made for its solar system.'],
    table: ['Table', 'Drag it and the sun moves.'],
    drawer: ['Drawer', 'The two prompts are in here.'],
    crank: ['Crank', 'Turns everything.']
  },
  pt: {
    ring: ['Anel', 'Um jogo de corrida.<br>As 40 fotos são uma volta.'],
    wedge: ['Gomo', 'A Terra que um modelo fez para o sistema solar dele.'],
    table: ['Mesa', 'Arraste e o sol anda.'],
    drawer: ['Gaveta', 'Os dois pedidos ficam aqui.'],
    crank: ['Manivela', 'Gira tudo.']
  }
};
/** px of the window. `at`: the corner of the tag, and the room of its words, that go under it or, with `over`, on top.
 *  `line`: from the tag, by its corners, to a px of the piece. */
const SHAPES = {
  '': {
    width: 1200, height: 860, covers: { top: 24, bottom: 126 }, name: 26, text: 19,
    marks: {
      ring: { at: [64, 56, 250], line: [[130, 78], [312, 78], [312, 199]] },
      wedge: { at: [902, 56, 250], line: [[910, 78], [776, 78], [776, 208]] },
      table: { at: [64, 736, 200], line: [[107, 740], [107, 604], [302, 604]] },
      drawer: { at: [520, 736, 200], line: [[600, 758], [772, 758], [772, 708]] },
      crank: { at: [980, 736, 200], line: [[1026, 740], [1026, 588], [899, 588]] }
    }
  },
  '-phone': {
    width: 780, height: 1270, covers: { top: 120, bottom: 196 }, name: 40, text: 29,
    marks: {
      ring: { at: [36, 146, 400], over: true, line: [[74, 200], [74, 334]] },
      wedge: { at: [478, 146, 280], over: true, line: [[500, 200], [500, 356]] },
      table: { at: [36, 1076, 230], line: [[100, 1080], [100, 872]] },
      drawer: { at: [290, 1076, 230], line: [[400, 1080], [400, 950]] },
      crank: { at: [560, 1076, 220], line: [[637, 1080], [637, 829]] }
    }
  }
};

/** Runs in the page: the tags, their words and the lines to the pieces. */
function nameParts({ words, marks, name, text }) {
  document.getElementById('parts')?.remove();
  const parts = document.createElement('div');
  parts.id = 'parts';
  parts.style.cssText = 'position:fixed;inset:0;z-index:9;pointer-events:none;color:#181918';
  const ink = `stroke="#181918" stroke-width="${text / 9.5}"`;
  const lines = Object.values(marks).map(({ line }) => {
    const [x, y] = line[line.length - 1];
    return `<path d="M${line.map(point => point.join(' ')).join('L')}" fill="none" ${ink}/><circle cx="${x}" cy="${y}" r="${text / 3.8}" fill="#eee8df" ${ink}/>`;
  });
  const tags = Object.entries(marks).map(
    ([part, { at: [x, y, room], over }]) => `<div style="position:absolute;left:${x}px;top:${y}px">
      <b style="display:block;padding:.36em .62em .38em;border-radius:.36em;background:#eee8df;font:685 ${name}px/1 Archivo;font-stretch:76%">${words[part][0]}</b>
      <p style="position:absolute;left:.1em;${over ? 'bottom' : 'top'}:calc(100% + .46em);width:${room}px;margin:0;font:460 ${text}px/1.28 Archivo;text-wrap:balance">${words[part][1]}</p></div>`
  );
  parts.innerHTML = `<svg width="100%" height="100%">${lines.join('')}</svg>${tags.join('')}`;
  document.body.append(parts);
}

async function anatomy(shape) {
  const { width, height, covers, name, text, marks } = SHAPES[shape];
  const model = await visit({ width, height, covers });
  // The drawer opens a crack, as it does when the menu points at the prompts.
  await model.page.evaluate(() => window.stage.studio.hint('prompts'));
  await model.quiet();
  if (args.masters) await writeFile(join(args.masters, `anatomy${shape}.png`), await model.shoot());
  for (const [lang, words] of Object.entries(PARTS)) {
    await model.page.evaluate(nameParts, { words, marks, name, text });
    await model.go(20);
    await keep(`anatomy-${lang}${shape}`, await still(await model.shoot(), shape ? 960 : 1600));
  }
  await model.close();
}

/* ---------- the tour ---------- */

/** Every picture of the tour is 8 to 5. */
const TILE = { width: 960, height: 600 };
const SMALL = { width: 720, height: 450 };

/** One place at rest. `choose`: a choice of the store, and what is chosen. */
async function place(name, look, choose) {
  const at = await visit({ ...TILE, ...look });
  if (choose) {
    await at.page.evaluate(([choice, value]) => window.store[choice](value), choose);
    await at.quiet();
  }
  await keep(name, await still(await at.shoot(), TILE.width));
  await at.close();
}
/** Two prints land on the pile, and leave the way they came. */
async function game() {
  const pile = await visit({ ...TILE, hash: '#/corrida/opus-5.6-v4', covers: { top: 62, bottom: 70 } });
  await pile.page.evaluate(() => window.stage.studio.turnRings(9));
  await pile.quiet();
  await plan(pile.page, [{ at: 500, rings: 1 }, { at: 1700, rings: 1 }, { at: 3300, rings: -1 }, { at: 4300, rings: -1 }]);
  await record('game', pile, 5.4, filmOf({ ...SMALL, quality: 42 }), 0);
  await pile.close();
}
/** Saturn in the hand, that goes around and leans, once. */
async function planet() {
  const seconds = 6;
  const saturn = await visit({ ...TILE, hash: '#/orbitarium/gpt-6.3-astra-persistent-v3-source', covers: { left: 90 } });
  await saturn.page.evaluate(() => window.store.setBody('saturn'));
  await saturn.quiet();
  await saturn.quiet();
  await lead(saturn.page, { turnPlanet: [{ on: 360 }, { by: 13 }] }, seconds * 1000);
  await saturn.go(seconds * 1000);
  await record('planet', saturn, seconds, filmOf({ ...SMALL, quality: 44 }), 1);
  await saturn.close();
}
/** The sheets go back to the drawer and come up again to be read. It starts with them up, for whoever sees one frame. */
async function prompts(lang) {
  const drawer = await visit({ width: 1120, height: 700, lang });
  for (const to of ['prompts', 'home', 'prompts']) {
    await drawer.page.evaluate(name => window.store.go(name), to);
    await drawer.quiet();
  }
  await plan(drawer.page, [{ at: 1300, place: 'home' }, { at: 3100, place: 'prompts' }]);
  await record(`prompts-${lang}`, drawer, 5.6, filmOf({ ...SMALL, quality: 42 }), 0);
  await drawer.close();
}

/* ---------- the light, the still version, the story ---------- */

/** Pictures of the same size side by side, with nothing between them but air. */
async function row(pictures, width, height, columns = pictures.length, air = 10) {
  const tiles = await Promise.all(pictures.map(picture => sharp(picture).resize(width, height).toBuffer()));
  const rows = Math.ceil(tiles.length / columns);
  const placed = tiles.map((input, i) => ({ input, left: (i % columns) * (width + air), top: Math.floor(i / columns) * (height + air) }));
  return sharp({ create: { width: columns * (width + air) - air, height: rows * (height + air) - air, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(placed)
    .webp({ quality: 80, alphaQuality: 100, effort: 6, smartSubsample: true })
    .toBuffer();
}

/** Degrees around the table and over it. */
const LAMPS = [[-82, 42], [-40, 45], [0, 48], [46, 60]];
async function light() {
  const model = await visit({ width: 640, height: 720 });
  const pictures = [];
  let at = LAMPS[1];
  for (const lamp of LAMPS) {
    await model.page.evaluate(([around, height]) => window.stage.studio.moveLight(around, height), [lamp[0] - at[0], lamp[1] - at[1]]);
    await model.go(2500);
    at = lamp;
    pictures.push(await model.shoot());
  }
  await keep('light', await row(pictures, 440, 495));
  await keep('light-phone', await row(pictures, 440, 495, 2));
  await model.close();
}

/** The same window with and without a graphics card. */
async function versions() {
  const pictures = [];
  for (const photos of [false, true]) {
    const opening = await visit({ ...TILE, css: BARE, still: photos });
    pictures.push(await opening.shoot());
    await opening.close();
  }
  await keep('versions', await row(pictures, 800, 500));
}

async function story() {
  const small = async (n, picture) => keep(`story-${n}`, await still(await sharp(picture).resize(1120, 700, { position: 'left' }).toBuffer(), 560));
  await small(1, '_spec/garagem/esqueleto-1440.webp');
  await small(2, '_spec/garagem/mock.webp');
  const site = await visit({ width: 1440, height: 900, lang: 'pt', css: '* { animation: none !important; }', density: 1 });
  await small(4, await site.shoot());
  await site.close();
  if (typeof args.first !== 'string') return;
  // The model in the mockup and on the first screen: the same cut of each half of the file.
  const { width, height } = await sharp(args.first).metadata();
  const cut = x => sharp(args.first).extract({ left: Math.round(width * x), top: 0, width: Math.round(height * 0.8), height }).toBuffer();
  await small(3, await row([await cut(0.238), await cut(0.739)], 555, 700));
}

const PICTURES = {
  hero,
  anatomy: () => anatomy(''),
  'anatomy-phone': () => anatomy('-phone'),
  racing: () => place('racing', { hash: '#/corrida' }, ['electGame', 4]),
  game,
  // Two neighbours in front that do not look alike at all.
  orbitarium: () => place('orbitarium', { hash: '#/orbitarium', covers: { left: 90 } }, ['setAuthor', 3]),
  planet,
  archive: () => place('archive', { width: 1920, height: 1200, hash: '#/arquivo', css: BARE, density: 1 }),
  'prompts-en': () => prompts('en'),
  'prompts-pt': () => prompts('pt'),
  light, versions, story
};

for (const folder of [OUT, args.masters]) if (folder) await mkdir(folder, { recursive: true });
for (const [name, make] of Object.entries(PICTURES)) if (!args.only || String(args.only).split(',').some(word => name.includes(word))) await make();
await browser.close();
await server.close();
say('done');
