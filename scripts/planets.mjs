#!/usr/bin/env node
// Turns the raw planet captures of each Orbitarium run into what the dome projects:
//   public/planets/<runId>/<body>-{1024,512}.webp   globe centred, radius 47% of the square, black around it
//   public/planets/<runId>/saturn-{1280,640}.webp   whole rings, sky faded to black at the edges
//
// Usage: node scripts/planets.mjs --captures <dir>
// <dir>/discs.json lists every capture: [{ run, body, path, cx, cy, r, rim? }] in pixels of the file.
// rim: where the mask reaches zero, in globe radii (smaller for runs with a grey shell around the globe).
// The captures are screenshots of each project running locally, labels and orbit lines switched off
// with the project's own controls. They are too big for the repository, so only the result is kept.
// The maps that make each planet turn live in the same folders: see scripts/planet-maps.mjs.

import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'planets');
const FILL = 0.94; // globe diameter / square side
const SIZE = 1024;

const dir = process.argv[process.argv.indexOf('--captures') + 1];
const discs = JSON.parse(readFileSync(join(dir, 'discs.json'), 'utf8'));

/** Crop that may run past the edges of the capture: the missing part is black, like the sky. */
async function crop(path, left, top, width, height) {
  const image = sharp(path).removeAlpha();
  const { width: w, height: h } = await image.metadata();
  const x0 = Math.max(0, Math.round(left));
  const y0 = Math.max(0, Math.round(top));
  const x1 = Math.min(w, Math.round(left + width));
  const y1 = Math.min(h, Math.round(top + height));
  return sharp(
    await image
      .extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 })
      .extend({
        left: x0 - Math.round(left),
        top: y0 - Math.round(top),
        right: Math.round(left + width) - x1,
        bottom: Math.round(top + height) - y1,
        background: '#000'
      })
      .png()
      .toBuffer()
  );
}

// Keeps a thin atmosphere and fades the stars and neighbours out.
const mask = rim =>
  Buffer.from(
    `<svg width="${SIZE}" height="${SIZE}"><defs><radialGradient id="g" gradientUnits="userSpaceOnUse" cx="50%" cy="50%" r="${(SIZE / 2) * FILL * rim}">` +
      `<stop offset="${1 / rim}" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>` +
      `<rect width="100%" height="100%" fill="url(#g)"/></svg>`
  );

const sky = Buffer.from(
  '<svg width="1280" height="1068"><defs><radialGradient id="g"><stop offset=".925" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>' +
    '<ellipse cx="640" cy="534" rx="640" ry="534" fill="url(#g)"/></svg>'
);

async function globe({ path, cx, cy, r, rim = 1.055 }) {
  const side = (2 * r) / FILL;
  const square = await (await crop(path, cx - side / 2, cy - side / 2, side, side)).resize(SIZE, SIZE, { kernel: 'lanczos3' }).png().toBuffer();
  const cut = await sharp(square).composite([{ input: mask(rim), blend: 'dest-in' }]).png().toBuffer();
  return sharp(cut).flatten({ background: '#000' }).png().toBuffer();
}

await Promise.all(
  discs.map(async disc => {
    const out = join(OUT, disc.run);
    mkdirSync(out, { recursive: true });
    if (disc.body === 'saturn') {
      // Rings reach about 2.35 globe radii to each side and 2 up and down.
      const [width, height] = [disc.r * 5.75, disc.r * 4.8];
      const wide = await (await crop(disc.path, disc.cx - width / 2, disc.cy - height / 2, width, height)).resize(1280, 1068, { fit: 'fill' }).png().toBuffer();
      const cut = await sharp(wide).composite([{ input: sky, blend: 'dest-in' }]).png().toBuffer();
      const image = await sharp(cut).flatten({ background: '#000' }).linear(1.07, -17).png().toBuffer(); // the sky of each app becomes black: black is no light on the dome
      await sharp(image).webp({ quality: 80 }).toFile(join(out, 'saturn-1280.webp'));
      await sharp(image).resize(640).webp({ quality: 74 }).toFile(join(out, 'saturn-640.webp'));
      return;
    }
    const image = await globe(disc);
    await sharp(image).webp({ quality: 82 }).toFile(join(out, `${disc.body}-1024.webp`));
    await sharp(image).resize(512).webp({ quality: 76 }).toFile(join(out, `${disc.body}-512.webp`));
  })
);
console.log(`planets ${discs.length} captures → ${OUT}`);
