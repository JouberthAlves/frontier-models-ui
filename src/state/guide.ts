import { useSyncExternalStore } from 'react';

// The guide speaks only to whoever said yes. The answer to the question is kept for good; that the guide is on, and what
// it already said, until the visit ends. Where the browser refuses to keep anything all of it lives as long as the page.
const ANSWERED = 'fm-guide';
const VISIT = 'fm-guide-done';

interface GuideState {
  /** The question was answered, whatever the answer was: it never comes back. */
  answered: boolean;
  on: boolean;
  /** Hints that were answered by the gesture, or passed over, in this visit. */
  done: readonly string[];
}

function read(store: () => Storage, key: string): string | null {
  try {
    return store().getItem(key);
  } catch {
    return null;
  }
}
function keep(store: () => Storage, key: string, value: string) {
  try {
    store().setItem(key, value);
  } catch {
    /* storage blocked */
  }
}
const [forGood, forNow] = [() => window.localStorage, () => window.sessionStorage];

function firstState(): GuideState {
  const visit = read(forNow, VISIT);
  const [mode, ...done] = visit?.split(' ') ?? ['off'];
  return { answered: read(forGood, ANSWERED) !== null, on: mode === 'on', done };
}

let state = firstState();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

function set(patch: Partial<GuideState>) {
  state = { ...state, ...patch };
  if (state.answered) keep(forGood, ANSWERED, '1');
  keep(forNow, VISIT, [state.on ? 'on' : 'off', ...state.done].join(' '));
  listeners.forEach(listener => listener());
}

// Answered in another tab: this one does not ask again, and takes back a question that is on the page.
window.addEventListener('storage', ({ key, newValue }) => {
  if (key !== ANSWERED || newValue === null || state.answered) return;
  state = { ...state, answered: true };
  listeners.forEach(listener => listener());
});

export const getGuide = () => state;
export const useGuide = () => useSyncExternalStore(subscribe, getGuide);

/** On. `here`: the hints of the place. Where all of them were seen they come again: whoever asks for the guide gets it. */
export function startGuide(here: readonly string[]) {
  const seen = here.every(id => state.done.includes(id));
  set({ answered: true, on: true, done: seen ? state.done.filter(id => !here.includes(id)) : state.done });
}
export const endGuide = () => set({ answered: true, on: false });
/** "Not now", said or meant. */
export const declineGuide = () => {
  if (!state.answered) set({ answered: true });
};
/** `all`: every hint there is. After the last one the guide ends by itself, and the next time starts from the beginning. */
export function finishHint(ids: readonly string[], all: readonly string[]) {
  const news = ids.filter(id => !state.done.includes(id));
  if (!news.length) return;
  const done = [...state.done, ...news];
  if (all.every(id => done.includes(id))) set({ on: false, done: [] });
  else set({ done });
}
