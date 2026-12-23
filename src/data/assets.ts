import { savesData } from '../lib/connection';
import type { Body, State } from '../state/store';
import { olderRuns, orbitArena, racingArena } from './archive';
import { poseOf } from './poses';

const base = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Phones get the half-size files, also when they lie on their side. */
const side = Math.min(window.innerWidth, window.screen.width, window.screen.height);
const compact = side < 768;

/** px of the sheet with the 40 photos of a lap: for rings that lie down, where that is all they can show, and for a row of
 *  photos that stand. */
export const SHEET = { small: side < 500 ? 720 : 1200, large: compact ? 1200 : 2400 };
const sheetSrc = (runId: string, size: number) => `${base}/laps/${runId}-${size}.webp`;
/** The 40 photos of a lap: 5 columns, 8 rows, lined up by zone. */
export const lapSrc = (runId: string) => sheetSrc(runId, SHEET.small);
/** The same, larger, or null. */
export const largeLapSrc = (runId: string) => (SHEET.small === SHEET.large || savesData() ? null : sheetSrc(runId, SHEET.large));
/** One of those photos, large, for an open game. */
export const photoSrc = (runId: string, photo: number) => `${base}/laps/${runId}/${photo}.webp`;
/** ms the lap rests on a photo, or the globe on an open planet, before the large files are fetched. */
export const REST = 150;

/** The surface of a planet as that author shows it, without light, and the rings of Saturn (scripts/planet-maps.mjs). */
export const mapSrc = (runId: string, body: Body) => `${base}/planets/${runId}/${body}-map-${compact ? 1024 : 2048}.webp`;
/** The same surface at twice the size, or null: phones and whoever saves data do without it, and so do the planets that
 *  have no more detail than that in their own project. */
export function largeMapSrc(runId: string, body: Body): string | null {
  return compact || savesData() || !poseOf(runId, body)?.large ? null : `${base}/planets/${runId}/${body}-map-4096.webp`;
}
/** Is a globe that is `px` of the screen wide drawn larger than the usual map can show? */
export const wantsLarge = (px: number) => px * Math.PI > 2048 * 1.2;
export const ringsSrc = (runId: string) => `${base}/planets/${runId}/saturn-rings.webp`;

/** Picture of a run outside the current arenas (scripts/lib/thumbs.mjs). */
export const thumbSrc = (runId: string) => `${base}/thumbs/${runId}-small.webp`;
/** The same for the one that is in the hand. */
export const largeThumbSrc = (runId: string) => (savesData() ? thumbSrc(runId) : `${base}/thumbs/${runId}.webp`);
export const audioSrc = (runId: string) => `${base}/audio/${runId}.mp3`;

/** The picture that goes inside the drawing of the circuit. */
export const coverSrc = (runId: string) => `${base}/covers/${runId}.webp`;

/** The paper of the globe: the Earths of all the authors, one wedge each (scripts/globe.mjs). */
export const globeSrc = `${base}/globe/earth-${compact ? 1024 : 2048}.webp`;

/** The same paper at twice the size, for the Orbitarium, where the globe fills the picture. Phones do without it, and so
 *  does whoever saves data. */
export const fineGlobeSrc = compact || savesData() ? null : `${base}/globe/earth-4096.webp`;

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
