// Pictures of the runs outside the current arenas: the prints of Arquivo.
//   public/thumbs/<runId>.webp        racing 1600 x 900, solar systems square
//   public/thumbs/<runId>-small.webp  the same for phones, made from the file above
//
// A racing run gets one of the scenes it left in the archive. A run whose archive has none, or none that shows
// it well, has its large file made another way and kept in public/thumbs: the racing games by
// scripts/shots/early.mjs, the solar systems by hand. Only the small file of those is written here.

import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

/** Scene of each racing run, when it is not the first: the first of these is dark or has the frame rate on it. */
const SCENES = { 'gpt-6-astra-v3.4': 2, 'sonnet-5.5-v3.4': 2, 'opus-5.5-v3.4': 8, 'gemini-4-argon-v3.4': 4, 'fable-5.2-v3.4.1': 8 };

/** Racing runs with a print of the game itself. */
const PRINTS = new Set(['gpt-6.1-sol', 'gemini-3.8-flash', 'gpt-6-astra', 'gemini-3.8-v3.4']);

/** Tells which runs have a picture on disk. */
export function findThumbs(out, runs) {
  for (const run of runs) run.thumb = existsSync(join(out, `${run.id}.webp`));
}

/** sceneOf(run, n): the picture of that scene in the archive, or null. */
export async function buildThumbs(out, racing, solar, sceneOf) {
  mkdirSync(out, { recursive: true });
  const runs = [...racing, ...solar];
  for (const entry of readdirSync(out)) {
    if (!runs.some(({ id }) => entry === `${id}.webp`)) rmSync(join(out, entry), { recursive: true, force: true });
  }
  for (const run of racing) {
    const scene = !PRINTS.has(run.id) && sceneOf(run, SCENES[run.id] ?? 1);
    if (scene) await sharp(scene).resize(1600, 900, { fit: 'cover', kernel: 'lanczos3' }).webp({ quality: 78, effort: 6 }).toFile(join(out, `${run.id}.webp`));
  }
  findThumbs(out, runs);
  for (const { id, thumb } of runs) {
    if (thumb) await sharp(join(out, `${id}.webp`)).resize(960, 720, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 78, effort: 6 }).toFile(join(out, `${id}-small.webp`));
  }
  console.log(`thumbs ${runs.filter(run => run.thumb).length} of ${runs.length}`);
}
