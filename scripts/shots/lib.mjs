// Prints of the racing games, taken by running a copy of each game in a headless browser.
// One file per game says how to place the car; this file has what they share.
//
//   node scripts/shots/<runId>.mjs --src <copy of the game's source folder> --out <folder of the masters>
//     [--size 2560x1440] [--only 0,7,12] [--minutes 6] [--covers [name,name]]
//
// It resumes: a master already in the folder is not taken again. Exit code 3: time is over, run it again.
// scripts/shots/publish.mjs turns the masters into the files of the site.

import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(import.meta.url)('playwright');

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2'
};

export function parseArgs(argv = process.argv.slice(2)) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (!argv[i].startsWith('--')) continue;
    const next = argv[i + 1];
    out[argv[i].slice(2)] = next && !next.startsWith('--') ? argv[(i += 1)] : true;
  }
  return out;
}

export const lapStops = runId => {
  const track = JSON.parse(readFileSync(join(ROOT, 'src/data/tracks.json'), 'utf8'))[runId];
  return track.u.map(u => Math.round(u * track.len));
};

/** Read-only server of one folder, on a free port. */
export async function serve(folder) {
  const root = resolve(folder);
  const server = createServer((req, res) => {
    const file = normalize(join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    const path = file.startsWith(root) && existsSync(file) && statSync(file).isDirectory() ? join(file, 'index.html') : file;
    if (!path.startsWith(root) || !existsSync(path)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': MIME[extname(path).toLowerCase()] ?? 'application/octet-stream' });
    res.end(readFileSync(path));
  });
  await new Promise(done => server.listen(0, '127.0.0.1', () => done(null)));
  const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
  return { url: `http://127.0.0.1:${port}`, close: () => server.close() };
}

// Runs in the page before the game. The game gets its frames from here: freely while it loads and, after
// hold(), one by one. Software rendering takes seconds per frame, so the clock of the game cannot be the real one.
function clock() {
  let queue = [];
  let id = 0;
  let held = false;
  let now = 0;
  const flush = time => {
    const due = queue;
    queue = [];
    for (const [, fn] of due) fn(time);
  };
  window.requestAnimationFrame = fn => {
    id += 1;
    queue.push([id, fn]);
    if (!held && queue.length === 1) setTimeout(() => held || flush(performance.now()), 16);
    return id;
  };
  window.cancelAnimationFrame = which => { queue = queue.filter(([n]) => n !== which); };
  window.shots = {
    hold() { held = true; now = performance.now(); },
    /** Draws n frames, `ms` apart for the game. */
    step(n, ms) { for (let i = 0; i < n; i += 1) flush((now += ms)); },
    /** The canvas as it is now. Only valid in the same task that drew it. */
    grab(selector) { return document.querySelector(selector).toDataURL('image/png').slice(22); }
  };
}

/**
 * game = {
 *   id, path: address after the host, canvas: selector,
 *   folder: optional, what to serve instead of --src,
 *   ready: page function, true when the game can be placed,
 *   prepare: page function, once after loading,
 *   init: optional page function, runs before the game's own code,
 *   boot: optional [width, height] of the window while loading, for a game that draws a lot to warm up,
 *   photo: page function (metres) => PNG of the lap photo there, in base64,
 *   covers: { name: { fn: page function (arg) => PNG in base64, arg } or a pose for free() },
 *   free: page function ({ pos, look, fov }) => PNG with the camera anywhere, in base64,
 *   patch: { file: glob, edit: text => text }, a change in a script on its way to the browser, to reach what a build closed
 * }
 */
export async function run(game) {
  const args = parseArgs();
  const [width, height] = (args.size ?? '2560x1440').split('x').map(Number);
  const out = resolve(args.out);
  mkdirSync(out, { recursive: true });
  const until = Date.now() + Number(args.minutes ?? 6) * 60_000;

  const jobs = [];
  if (args.covers) {
    // A JSON file of poses is for looking for a cover; the chosen ones live in the game's own file.
    const covers = String(args.covers).endsWith('.json') ? JSON.parse(readFileSync(args.covers, 'utf8')) : game.covers;
    const names = args.covers === true || covers !== game.covers ? Object.keys(covers) : args.covers.split(',');
    for (const name of names) {
      const cover = covers[name];
      jobs.push({ file: join(out, `cover-${name}.png`), ...(cover.fn ? cover : { fn: game.free, arg: cover }) });
    }
  } else {
    const only = args.only ? new Set(String(args.only).split(',').map(Number)) : null;
    lapStops(game.id).forEach((metres, i) => {
      if (!only || only.has(i)) jobs.push({ file: join(out, `${i}.png`), fn: game.photo, arg: metres });
    });
  }
  const todo = jobs.filter(job => !existsSync(job.file));
  if (!todo.length) return console.log(`${game.id}: nothing to take`);

  const server = await serve(game.folder ?? args.src);
  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required']
  });
  let timeOver = false;
  try {
    const [bootWidth, bootHeight] = game.boot ?? [width, height];
    const page = await browser.newPage({ viewport: { width: bootWidth, height: bootHeight }, deviceScaleFactor: 1 });
    page.setDefaultTimeout(0);
    page.on('pageerror', error => console.log('page error:', error.message.slice(0, 300)));
    page.on('console', m => m.type() === 'error' && console.log('console:', m.text().slice(0, 300)));
    await page.route('**/*', route => (/^(data|blob):/.test(route.request().url()) || route.request().url().startsWith(server.url) ? route.continue() : route.abort()));
    if (game.patch) {
      await page.route(game.patch.file, async route => {
        const response = await route.fetch();
        await route.fulfill({ response, body: game.patch.edit(await response.text()) });
      });
    }
    await page.addInitScript(clock);
    if (game.init) await page.addInitScript(game.init);
    let from = Date.now();
    const lap = () => {
      const s = ((Date.now() - from) / 1000).toFixed(1);
      from = Date.now();
      return `${s} s`;
    };
    await page.goto(server.url + game.path, { waitUntil: 'commit' });
    await page.waitForFunction(game.ready, null, { polling: 500, timeout: 600_000 });
    await page.evaluate(() => window.shots.hold());
    console.log(`${game.id}: loaded in ${lap()}`);
    if (game.boot) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(w => innerWidth === w, width, { polling: 100 });
    }
    if (game.prepare) await page.evaluate(game.prepare);
    console.log(`prepared in ${lap()}`);
    for (const job of todo) {
      if (Date.now() > until) {
        timeOver = true;
        break;
      }
      const png = Buffer.from(await page.evaluate(job.fn, job.arg), 'base64');
      writeFileSync(`${job.file}.part`, png);
      renameSync(`${job.file}.part`, job.file);
      console.log(`${job.file.split('/').pop()} ${JSON.stringify(job.arg)} ${lap()}`);
    }
  } finally {
    await browser.close();
    server.close();
  }
  if (timeOver) process.exitCode = 3;
}
