import { useSyncExternalStore } from 'react';
import { racingArena } from '../data/archive';
import { audioSrc } from '../data/assets';
import { getState, subscribe } from './store';

// One lap of sound at a time, only by click. Leaving the game stops it.
let lap: { game: number; audio: HTMLAudioElement } | null = null;
let playing: number | null = null;
let failed: number | null = null;
const listeners = new Set<() => void>();

const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

function tell(game: number | null) {
  if (game === playing) return;
  playing = game;
  listeners.forEach(listener => listener());
}

function stop() {
  const audio = lap?.audio;
  lap = null;
  audio?.pause();
  tell(null);
}

/** The sound did not come: the button says so, and offers another try. */
function fail(game: number) {
  stop();
  failed = game;
  listeners.forEach(listener => listener());
}

function open(game: number, from: number) {
  failed = null;
  const audio = new Audio(audioSrc(racingArena[game].id));
  audio.addEventListener('loadedmetadata', () => {
    audio.currentTime = from * audio.duration;
  }, { once: true });
  /** Only the current lap answers: an older one may still fail or pause late. */
  const on = (event: 'play' | 'pause' | 'ended' | 'error', answer: () => void) => audio.addEventListener(event, () => lap?.audio === audio && answer());
  // The system may also pause it, and play it again: headphones, media keys, a call.
  on('play', () => tell(game));
  on('pause', () => tell(null));
  on('ended', stop);
  on('error', () => fail(game));
  return { game, audio };
}

export const pauseLap = () => lap?.audio.pause();

/** Plays, or pauses, the lap of a game. The first time it starts at a fraction of the lap, 0 to 1; a paused one goes on
 *  from where it was. */
export function toggleLap(game: number, from = 0) {
  if (playing === game) return pauseLap();
  if (lap?.game !== game) {
    stop();
    lap = open(game, from);
  }
  const { audio } = lap;
  // A pause during the download also rejects: that one is not a failure.
  audio.play().catch((error: DOMException) => error.name !== 'AbortError' && lap?.audio === audio && fail(game));
}

/** How much of the lap has been heard, 0 to 1. */
export const lapFraction = () => (lap?.audio.duration ? lap.audio.currentTime / lap.audio.duration : 0);
export function seekLap(fraction: number) {
  if (lap?.audio.duration) lap.audio.currentTime = fraction * lap.audio.duration;
}

/** Game whose lap is playing, or null. */
export const useLapSound = () => useSyncExternalStore(listen, () => playing);
/** Game whose sound did not load, or null. */
export const useLapFailed = () => useSyncExternalStore(listen, () => failed);

subscribe(() => {
  const { place, game } = getState();
  if (lap && (place !== 'race' || game !== lap.game)) stop();
});
