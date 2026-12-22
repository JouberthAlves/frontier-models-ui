import { racingArena } from './archive';
import raw from './tracks.json';

export interface Track {
  /** Circuit name given by the game. */
  name: string;
  /** Lap length and climb, in metres. */
  len: number;
  climb: number;
  /** Lap fractions where the four zones start, plus the end. */
  zones: number[];
  /** Centre line in metres: [x, z, height], evenly spaced. */
  p: number[][];
  /** Lap fraction of each of the 40 photos. */
  u: number[];
}

const tracks: Record<string, Track> = raw;

/** Circuits of the Racing arena, in `current_arena` order. */
export const arenaTracks: Track[] = racingArena.map(run => {
  const track = tracks[run.id];
  if (!track) throw new Error(`tracks.json has no "${run.id}": run npm run sync`);
  return track;
});
