import { useSyncExternalStore } from 'react';
import { orbitArena, promptKeys, racingArena } from '../data/archive';
import { clamp, mod } from '../lib/math';
import { formatRoute, parseRoute } from './routes';

/** `race` is one open game, `author` is one open Orbitarium. */
export type Place = 'home' | 'racing' | 'race' | 'orbitarium' | 'author' | 'prompts' | 'archive';
export const BODIES = ['earth', 'moon', 'mars', 'jupiter', 'saturn'] as const;
export type Body = (typeof BODIES)[number];

export interface State {
  place: Place;
  /** Index in `racingArena`: the game whose track is drawn, and the open one in `race`. */
  game: number;
  /** Index in `orbitArena`: the author in front of the globe, and the open one in `author`. */
  author: number;
  /** Second project of a comparison, in the arena of the open one. */
  other: number | null;
  body: Body;
  /** Fixed scene in the front photo (S number), or null while the lap is showing. */
  scene: number | null;
  /** Key of the prompt on the paper: one of `promptKeys`. */
  prompt: string;
  /** Key of the run picked in the archive, outside the current arenas. */
  older: string | null;
  /** Narrow screens show three rows in `racing`: the first of them. */
  firstRow: number;
  /** Zone of the lap in front, 0 to 3. */
  zone: number;
}

export const ROWS_PER_PAGE = 3;
const LAST_FIRST_ROW = Math.max(0, racingArena.length - ROWS_PER_PAGE);

const CLOSED = { other: null, body: 'earth', scene: null, older: null } as const;

const initial: State = { place: 'home', game: 0, author: 0, ...CLOSED, prompt: promptKeys[0] ?? '', firstRow: 0, zone: 1 };

let state: State = { ...initial, ...parseRoute(window.location.hash) };
/** The visitor came by a link to somewhere other than the start. */
export const deepLinked = state.place !== 'home';
const listeners = new Set<() => void>();

export const getState = () => state;
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export const useStore = <T>(select: (state: State) => T): T => useSyncExternalStore(subscribe, () => select(state));

function set(patch: Partial<State>, history: 'push' | 'replace' = 'push') {
  state = { ...state, ...patch };
  const hash = formatRoute(state);
  if (hash !== window.location.hash) window.history[`${history}State`](null, '', hash);
  listeners.forEach(listener => listener());
}

const rowsAround = (game: number) => clamp(game - 1, 0, LAST_FIRST_ROW);

/** Going to a place closes whatever was picked in the one before. */
function visit(patch: Partial<State> & Pick<State, 'place'>, history?: 'replace') {
  set({ ...CLOSED, firstRow: rowsAround(patch.game ?? state.game), ...patch }, history);
}

// Back, forward and a hand-edited address. An unknown route becomes the start.
function readAddress() {
  if (window.location.hash !== formatRoute(state)) visit(parseRoute(window.location.hash), 'replace');
}
window.addEventListener('popstate', readAddress);
window.addEventListener('hashchange', readAddress);
if (window.location.hash !== formatRoute(state)) window.history.replaceState(null, '', formatRoute(state));

/* ---------- places ---------- */
export const go = (place: Exclude<Place, 'race' | 'author'>) => visit({ place });
export const openGame = (game: number) => visit({ place: 'race', game });
export const openAuthor = (author: number) => visit({ place: 'author', author });
export const openPrompt = (prompt: string) => visit({ place: 'prompts', prompt });
export const openScene = (game: number, scene: number) => visit({ place: 'race', game, scene });

const PARENT: Partial<Record<Place, 'racing' | 'orbitarium'>> = { race: 'racing', author: 'orbitarium' };
/** The place one level up: what Escape and the back button do. */
export const parentOf = (place: Place) => PARENT[place] ?? 'home';
export const goUp = () => go(parentOf(state.place));

/* ---------- choices ---------- */
/** Chooses the game whose track is drawn, without opening it. */
export function electGame(game: number) {
  if (game === state.game) return;
  const visible = game >= state.firstRow && game < state.firstRow + ROWS_PER_PAGE;
  set({ game, firstRow: visible ? state.firstRow : rowsAround(game) });
}
export function pageRows(direction: 1 | -1) {
  const firstRow = clamp(state.firstRow + direction * ROWS_PER_PAGE, 0, LAST_FIRST_ROW);
  set({ firstRow, game: clamp(state.game, firstRow, firstRow + ROWS_PER_PAGE - 1) });
}
/** Turning the globe: the address follows without filling the history. */
export function setAuthor(author: number) {
  const next = mod(author, orbitArena.length);
  set({ author: next, other: state.place === 'author' && state.other === next ? null : state.other }, 'replace');
}
export const compareWith = (other: number | null) => set({ other });
export const setBody = (body: Body) => set({ body });
export const setScene = (scene: number | null) => set({ scene });
export const pickOlder = (key: string | null) => set({ older: key });
export const setZone = (zone: number) => set({ zone });
