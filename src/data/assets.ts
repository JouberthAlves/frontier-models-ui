import { isSmallScreen } from '../lib/motion';
import type { Body } from '../state/store';
import { orbitArena, racingArena } from './archive';

const base = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Phones get the half-size files. */
export const compact = isSmallScreen();

/** The 40 photos of a lap: 5 columns, 8 rows, lined up by zone. */
export const lapSrc = (runId: string) => `${base}/laps/${runId}-${compact ? 1200 : 2400}.webp`;
/** One of those photos, large, for an open game. */
export const photoSrc = (runId: string, photo: number) => `${base}/laps/${runId}/${photo}.webp`;
/** ms the lap rests on a photo before its large version is fetched. */
export const REST = 150;

export const planetSrc = (runId: string, body: Body) =>
  `${base}/planets/${runId}/${body}-${body === 'saturn' ? (compact ? 640 : 1280) : compact ? 512 : 1024}.webp`;

export const thumbSrc = (runId: string) => `${base}/thumbs/${runId}.webp`;
export const audioSrc = (runId: string) => `${base}/audio/${runId}.mp3`;

/** Pictures of the first screen: what the entry waits for. */
export const firstPictures = [...racingArena.map(run => lapSrc(run.id)), ...orbitArena.map(run => planetSrc(run.id, 'earth'))];
