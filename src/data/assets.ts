import { isSmallScreen } from '../lib/motion';
import type { Body } from '../state/store';
import { racingArena } from './archive';

const base = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Phones get the half-size files. */
export const compact = isSmallScreen();

/** The 40 photos of a lap: 5 columns, 8 rows, lined up by zone. */
export const lapSrc = (runId: string) => `${base}/laps/${runId}-${compact ? 1200 : 2400}.webp`;
/** One of those photos, large, for an open game. */
export const photoSrc = (runId: string, photo: number) => `${base}/laps/${runId}/${photo}.webp`;
/** ms the lap rests on a photo, or the globe on an open planet, before the large files are fetched. */
export const REST = 150;

export const planetSrc = (runId: string, body: Body) =>
  `${base}/planets/${runId}/${body}-${body === 'saturn' ? (compact ? 640 : 1280) : compact ? 512 : 1024}.webp`;

/** What makes a planet turn: its surface map, its light with its glow, the part of the ground that shines more, its slopes and the rings of Saturn. */
export const mapSrc = (runId: string, body: Body) => `${base}/planets/${runId}/${body}-map-${compact ? 1024 : 2048}.webp`;
export const lightSrc = (runId: string, body: Body) => `${base}/planets/${runId}/${body}-light.webp`;
export const secondSrc = (runId: string, body: Body) => `${base}/planets/${runId}/${body}-second-1024.webp`;
export const reliefSrc = (runId: string, body: Body) => `${base}/planets/${runId}/${body}-relief.webp`;
export const ringsSrc = (runId: string) => `${base}/planets/${runId}/saturn-rings.webp`;

export const thumbSrc = (runId: string) => `${base}/thumbs/${runId}.webp`;
export const audioSrc = (runId: string) => `${base}/audio/${runId}.mp3`;

/** The picture that goes inside the drawing of the circuit. */
export const coverSrc = (runId: string) => `${base}/covers/${runId}.webp`;

/** The paper of the globe: the Earths of all the authors, one wedge each (scripts/globe.mjs). */
export const globeSrc = `${base}/globe/earth-${compact ? 1024 : 2048}.webp`;

/** Pictures of the first screen: what the entry waits for. */
export const firstPictures = [globeSrc, ...racingArena.map(run => lapSrc(run.id))];
