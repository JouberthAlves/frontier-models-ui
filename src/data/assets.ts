import { savesData } from '../lib/connection';
import type { Body, State } from '../state/store';
import { fileAt } from './address';
import { olderRuns, orbitArena, racingArena } from './archive';
import { poseOf } from './poses';

/** Phones get the half-size files, also when they lie on their side. The screen says it, not the window: one that opens narrow
 *  may be made wide later. Where Windows enlarges everything a laptop has a screen as low as a tablet, but it has a mouse. */
const side = Math.min(window.screen.width, window.screen.height);
const compact = side < (window.matchMedia('(pointer: coarse)').matches ? 768 : 480);

/** px of the sheet with the 40 photos of a lap: for rings that lie down, where that is all they can show, and for a row of
 *  photos that stand. */
export const SHEET = { small: side < 500 ? 720 : 1200, large: compact ? 1200 : 2400 };
const sheetSrc = (runId: string, size: number) => fileAt(`laps/${runId}-${size}.webp`);
/** The 40 photos of a lap: 5 columns, 8 rows, lined up by zone. */
export const lapSrc = (runId: string) => sheetSrc(runId, SHEET.small);
/** The same, larger, or null. */
export const largeLapSrc = (runId: string) => (SHEET.small === SHEET.large || savesData() ? null : sheetSrc(runId, SHEET.large));
/** One of those photos, large, for an open game. */
export const photoSrc = (runId: string, photo: number) => fileAt(`laps/${runId}/${photo}.webp`);
/** ms the lap rests on a photo, or the globe on an open planet, before the large files are fetched. */
export const REST = 150;

/** The surface of a planet as that author shows it, without light, and the rings of Saturn (scripts/planet-maps.mjs). */
export const mapSrc = (runId: string, body: Body) => fileAt(`planets/${runId}/${body}-map-${compact ? 1024 : 2048}.webp`);
/** The same surface at twice the size, or null: phones and whoever saves data do without it, and so do the planets that
 *  have no more detail than that in their own project. */
export function largeMapSrc(runId: string, body: Body): string | null {
  return compact || savesData() || !poseOf(runId, body)?.large ? null : fileAt(`planets/${runId}/${body}-map-4096.webp`);
}
/** Is a globe that is `px` of the screen wide drawn larger than the usual map can show? */
export const wantsLarge = (px: number) => px * Math.PI > 2048 * 1.2;
export const ringsSrc = (runId: string) => fileAt(`planets/${runId}/saturn-rings.webp`);

/** Picture of a run outside the current arenas (scripts/lib/thumbs.mjs). */
export const thumbSrc = (runId: string) => fileAt(`thumbs/${runId}-small.webp`);
/** The same for the one that is in the hand. */
export const largeThumbSrc = (runId: string) => (savesData() ? thumbSrc(runId) : fileAt(`thumbs/${runId}.webp`));
export const audioSrc = (runId: string) => fileAt(`audio/${runId}.mp3`);

/** The picture that goes inside the drawing of the circuit, for a drawing that is `px` of the screen wide. */
export const coverSrc = (runId: string, px: number) => fileAt(`covers/${runId}${px > 640 ? '' : '-1280'}.webp`);

/** The paper of the globe: the Earths of all the authors, one wedge each (scripts/globe.mjs). */
export const globeSrc = fileAt(`globe/earth-${compact ? 1024 : 2048}.webp`);

/** The same paper at twice the size, for the Orbitarium, where the globe fills the picture. Phones do without it, and so
 *  does whoever saves data. */
export const fineGlobeSrc = compact || savesData() ? null : fileAt(`globe/earth-4096.webp`);

/** What the entry waits for: the pictures that the place of the visitor is made of. The others come up later. */
export function firstPictures({ place, game, author }: State): string[] {
  switch (place) {
    case 'home':
    case 'racing':
      return [globeSrc, ...racingArena.map(run => lapSrc(run.id))];
    case 'race':
      return [photoSrc(racingArena[game].id, 0)];
    case 'author':
      return [mapSrc(orbitArena[author].id, 'earth')];
    case 'archive':
      return [globeSrc, ...olderRuns.filter(run => run.thumb).map(run => thumbSrc(run.id))];
    default:
      return [globeSrc];
  }
}
