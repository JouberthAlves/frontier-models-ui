// Turns the masters of a game into the files of the site.
//
//   node scripts/shots/publish.mjs <runId> --masters <folder> [--cover <picture>]
//
//   public/laps/<runId>/<0-39>.webp        the photos of the lap, 1920 wide
//   public/laps/<runId>-{2400,1200}.webp   the same 40 in one sheet, 5 x 8, laid out as in scripts/sync.mjs
//   public/covers/<runId>.webp             the picture inside the drawing of the circuit, 2560 wide
//
// scripts/sync.mjs leaves the photos of a run alone when it has a file in this folder.

import { existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { lapStops, parseArgs } from './lib.mjs';

const PUBLIC = resolve(dirname(fileURLToPath(import.meta.url)), '../../public');
const COLS = 5;
const runId = process.argv[2];
const args = parseArgs(process.argv.slice(3));

const scaled = (file, width, height) => sharp(file).flatten({ background: '#000' }).resize(width, height, { fit: 'cover', kernel: 'lanczos3' });

async function sheet(files, width, height, sigma) {
  const cells = await Promise.all(files.map(async (file, i) => ({
    input: await scaled(file, width, height).sharpen({ sigma, m1: 0.4, m2: 1.2 }).png().toBuffer(),
    left: (i % COLS) * width,
    top: Math.floor(i / COLS) * height
  })));
  const size = { width: COLS * width, height: (files.length / COLS) * height };
  await sharp({ create: { ...size, channels: 3, background: '#000' } })
    .composite(cells)
    .webp({ quality: 80, effort: 6 })
    .toFile(join(PUBLIC, 'laps', `${runId}-${size.width}.webp`));
}

if (args.masters) {
  const files = lapStops(runId).map((_, i) => join(resolve(args.masters), `${i}.png`));
  const missing = files.filter(file => !existsSync(file));
  if (missing.length) throw new Error(`${runId}: ${missing.length} masters missing, first ${missing[0]}`);
  mkdirSync(join(PUBLIC, 'laps', runId), { recursive: true });
  let bytes = 0;
  for (const [i, file] of files.entries()) {
    const out = join(PUBLIC, 'laps', runId, `${i}.webp`);
    await scaled(file, 1920, 1080).webp({ quality: Number(args.quality ?? 76), effort: 6 }).toFile(out);
    bytes += statSync(out).size;
  }
  await sheet(files, 480, 270, 0.6);
  await sheet(files, 240, 135, 0.6);
  console.log(`${runId}: ${files.length} photos, ${(bytes / 1e6).toFixed(1)} MB, ${Math.round(bytes / files.length / 1000)} KB each`);
}

if (args.cover) {
  mkdirSync(join(PUBLIC, 'covers'), { recursive: true });
  const out = join(PUBLIC, 'covers', `${runId}.webp`);
  const { width, height } = await sharp(resolve(args.cover))
    .flatten({ background: '#000' })
    .resize({ width: 2560, kernel: 'lanczos3', withoutEnlargement: true })
    .webp({ quality: 86, effort: 6 })
    .toFile(out);
  console.log(`${runId}: cover ${width}x${height}, ${Math.round(statSync(out).size / 1000)} KB`);
}
