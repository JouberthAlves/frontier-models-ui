#!/usr/bin/env node
// Turns the captures of a turning planet into the files the dome needs to turn it in the hand:
//   public/planets/<runId>/<body>-map-{2048,1024}.webp   the surface, equirectangular
//   public/planets/<runId>/<body>-light.webp             light and haze, which stay on the screen
//   public/planets/<runId>/<body>-second-1024.webp       only where a body shines on part of its ground
//   public/planets/<runId>/<body>-relief.webp            only where the ground has relief: slopes to the east above, to the north below
//   public/planets/<runId>/saturn-rings.webp             lit side, alpha, dark side
//   src/data/planetPoses.json                            pose of the photo, distance of the eye, shape
//
// Usage: node scripts/planet-maps.mjs --frames <dir> [--out <dir>] [body ...]
// <dir>/<body>/poses.json says what each frame is. The captures are too big for the repository.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { fill } from './lib/planetGrid.mjs';
import { fitRelief, fitSurface } from './lib/planetGround.mjs';
import { fitLight } from './lib/planetLight.mjs';
import { turned } from './lib/planetShape.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GRID = 256;
const FILL = 0.94; // diameter over side in the photo, as scripts/planets.mjs cuts it
const BODIES = ['earth', 'moon', 'mars', 'jupiter', 'saturn'];
// What planets.mjs does to the photo of Saturn: the model has to go through the same.
const SATURN_TONE = [1.07, -17 / 255];

const args = process.argv.slice(2);
const option = name => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : null);
const dir = resolve(option('--frames'));
const out = resolve(option('--out') ?? ROOT);
const wanted = args.length ? args : BODIES.filter(body => existsSync(join(dir, body, 'poses.json')));

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const round = (x, digits = 5) => Number(x.toFixed(digits));

async function readFrame(path, [gain, lift]) {
  const { data, info } = await sharp(path).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: Float32Array.from(data, v => clamp((v / 255) * gain + lift)) };
}

/** Grey map of the project itself, 0..1, read as if it were (x, y) of a map `width` wide. */
async function readMask(path) {
  const { data, info } = await sharp(path).removeAlpha().greyscale().raw().toBuffer({ resolveWithObject: true });
  return (x, y, width) => {
    const i = Math.min(info.width - 1, Math.floor((x / width) * info.width));
    const j = Math.min(info.height - 1, Math.floor((y / (width / 2)) * info.height));
    return data[j * info.width + i] / 255;
  };
}

const webp = (bytes, width, height, options) => sharp(bytes, { raw: { width, height, channels: 3 } }).webp({ effort: 6, ...options });

/** Panels side by side, 0..1. The rounding error goes to a fine noise: a slow gradient in 8 bits shows steps. */
function panels(list, path) {
  const width = GRID * list.length;
  const bytes = Buffer.alloc(width * GRID * 3);
  let seed = 7;
  const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  list.forEach((planes, p) => {
    for (let c = 0; c < GRID * GRID; c++)
      for (let k = 0; k < 3; k++) {
        const value = clamp(planes[k][c]) * 255;
        const whole = Math.floor(value);
        const at = (Math.floor(c / GRID) * width + p * GRID + (c % GRID)) * 3 + k;
        bytes[at] = Math.min(255, whole + (value - whole > noise() ? 1 : 0));
      }
  });
  return webp(bytes, width, GRID, { lossless: true }).toFile(path);
}

/** Outside the disc there is only sky: what the project draws there, faded as in the photo. The light goes on a
 *  little past the limb, so the edge of the disc never reads half black. */
function finish(fit, shape, rim) {
  const beyond = Uint8Array.from(fit.seen);
  const far = c => Math.hypot((c % GRID) + 0.5 - GRID / 2, Math.floor(c / GRID) + 0.5 - GRID / 2) / (GRID / 2) / shape.fill;
  for (let c = 0; c < beyond.length; c++) if (far(c) > 1) beyond[c] = 0;
  const inside = Uint8Array.from(beyond);
  const known = Uint8Array.from(fit.sky.n, (n, c) => (n > 0 && far(c) > 1 ? 1 : 0));
  const sky = fit.sky.sum.map(plane => plane.map((v, c) => (known[c] ? v / fit.sky.n[c] : 0)));
  fill(sky, known, GRID, GRID, false);
  fill([...fit.L, ...(fit.second ? fit.G : [])], beyond, GRID, GRID, false);
  for (let c = 0; c < inside.length; c++) {
    if (inside[c]) continue;
    const near = clamp((1.045 - far(c)) / 0.02);
    const fade = clamp((rim - (far(c) * shape.fill) / FILL) / (rim - 1));
    for (let k = 0; k < 3; k++) {
      fit.L[k][c] *= near;
      fit.G[k][c] *= near;
      fit.S[k][c] = sky[k][c] * fade;
    }
  }
}

/** Slopes as grey, 0.5 = flat, the two halves one above the other. Returns the slope that white stands for. */
async function writeRelief({ east, north }, width, path) {
  const sizes = Float32Array.from([...east, ...north], Math.abs).sort();
  const most = Math.max(0.05, sizes[Math.floor(sizes.length * 0.9985)]);
  const bytes = Buffer.alloc(east.length * 2);
  for (let t = 0; t < east.length; t++) {
    bytes[t] = Math.round(clamp(0.5 + (east[t] / most) * 0.5) * 255);
    bytes[east.length + t] = Math.round(clamp(0.5 + (north[t] / most) * 0.5) * 255);
  }
  const { size } = await sharp(bytes, { raw: { width, height: width, channels: 1 } }).toColourspace('srgb').webp({ quality: 80, effort: 6 }).toFile(path);
  return { most, size };
}

async function rings(from, to, sky) {
  const { inner, outer, lit, dark, alpha, shadowOnRings, shadowOnGlobe, evenShadow, litBy, darkBy } = JSON.parse(readFileSync(from, 'utf8'));
  const [gain, lift] = SATURN_TONE;
  const width = 1024;
  const row = (values, x, k) => {
    // mean of the part of the profile this pixel covers
    const [a, b] = [Math.floor((x / width) * values.length), Math.max(Math.floor((x / width) * values.length) + 1, Math.floor(((x + 1) / width) * values.length))];
    let sum = 0;
    for (let i = a; i < b; i++) sum += k === undefined ? values[i] : values[i][k];
    return sum / (b - a);
  };
  const bytes = Buffer.alloc(width * 3 * 3);
  for (let x = 0; x < width; x++) {
    const a = clamp(row(alpha, x));
    // The photo went darker after the ring was laid over the sky of the project; here it is laid over black.
    const shown = (side, k) => (a > 0.004 ? clamp((clamp((row(side, x, k) * a + (1 - a) * sky[k]) * gain + lift)) / a) : 0);
    for (let k = 0; k < 3; k++) {
      bytes[x * 3 + k] = Math.round(shown(lit, k) * 255);
      bytes[(width + x) * 3 + k] = Math.round(a * 255);
      bytes[(2 * width + x) * 3 + k] = Math.round(shown(dark ?? lit, k) * 255);
    }
  }
  await webp(bytes, width, 3, { lossless: true }).toFile(to);
  return { inner, outer, shadowOnRings, shadowOnGlobe, ...(evenShadow && { evenShadow }), ...(litBy && { litBy }), ...(darkBy && { darkBy }) };
}

async function make(body) {
  const started = Date.now();
  const from = join(dir, body);
  const pose = JSON.parse(readFileSync(join(from, 'poses.json'), 'utf8'));
  const to = join(out, 'public', 'planets', pose.runId);
  mkdirSync(to, { recursive: true });
  const saturn = body === 'saturn';
  const shape = { distance: pose.distance, reach: Math.sqrt(pose.distance ** 2 - 1), flat: pose.flat ?? 1, cx: pose.cx, cy: pose.cy, r: pose.r, fill: pose.fill ?? FILL };
  const frames = await Promise.all(
    pose.frames
      .filter(frame => !frame.heldout)
      .map(async frame => ({ ...(await readFrame(join(from, frame.file), saturn ? SATURN_TONE : [1, 0])), R: turned(pose.pose, frame.turn, frame.tilt), weight: frame.weight ?? 1 }))
  );
  const second = pose.second ? await readMask(join(from, pose.second)) : null;
  const fit = fitLight(frames, shape, { grid: GRID, second, ...pose.fit });
  finish(fit, shape, pose.rim ?? 1.055);

  const width = 2048;
  const secondAt = second && Float32Array.from({ length: (width * width) / 2 }, (_, i) => second((i % width) + 0.5, Math.floor(i / width) + 0.5, width));
  const relief = pose.relief ? fitRelief(frames, shape, { ...fit, grid: GRID, width }) : null;
  const surface = fitSurface(frames, shape, { ...fit, grid: GRID, width, secondAt, relief });
  const bytes = Buffer.alloc((width * width * 3) / 2);
  for (let k = 0; k < 3; k++) for (let t = 0; t < bytes.length / 3; t++) bytes[t * 3 + k] = Math.round(surface.A[k][t] * 255);
  const map = webp(bytes, width, width / 2, { quality: pose.quality ?? 82, smartSubsample: true });
  const files = [await map.toFile(join(to, `${body}-map-2048.webp`)), await webp(bytes, width, width / 2, { quality: 80, smartSubsample: true }).resize(width / 2, width / 4, { kernel: 'lanczos3' }).toFile(join(to, `${body}-map-1024.webp`))];
  const half = fit.L.map(plane => plane.map(v => v / 2));
  files.push(await panels(second ? [half, fit.S, fit.G] : [half, fit.S], join(to, `${body}-light.webp`)));
  if (second) files.push(await sharp(join(from, pose.second)).removeAlpha().greyscale().resize(1024, 512).webp({ quality: 80, effort: 6 }).toFile(join(to, `${body}-second-1024.webp`)));
  const slopes = relief && (await writeRelief(relief, width, join(to, `${body}-relief.webp`)));
  if (slopes) files.push(slopes);

  const store = join(out, 'src', 'data', 'planetPoses.json');
  const poses = existsSync(store) ? JSON.parse(readFileSync(store, 'utf8')) : {};
  poses[pose.runId] ??= {};
  poses[pose.runId][body] = {
    pose: pose.pose.map(v => round(v)),
    distance: round(pose.distance),
    ...(shape.fill !== FILL && { fill: round(shape.fill) }),
    ...(shape.flat !== 1 && { flat: round(shape.flat) }),
    ...(second && { second: true }),
    ...(slopes && { relief: round(slopes.most, 3) }),
    ...(saturn && { sun: pose.sun.map(v => round(v)), rings: await rings(join(from, 'rings.json'), join(to, 'saturn-rings.webp'), pose.sky ?? [0, 0, 0]) })
  };
  mkdirSync(dirname(store), { recursive: true });
  writeFileSync(store, `${JSON.stringify(poses, null, 2).replace(/\[[^[\]]*\]/g, list => list.replace(/\s+/g, ' ').replace('[ ', '[').replace(' ]', ']'))}\n`);
  console.log(`${pose.runId} ${body}  ${files.map(f => `${Math.round(f.size / 1024)} KB`).join(' + ')}  blind ${(surface.blind * 100).toFixed(2)}%  ${((Date.now() - started) / 1000).toFixed(0)} s`);
}

for (const body of wanted) await make(body);
