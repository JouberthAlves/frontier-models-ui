import { orbitArena, promptKeys, racingArena, type Run } from '../data/archive';
import type { State } from './store';

const indexOf = (runs: Run[], id: string) => runs.findIndex(run => run.id === id);

/** `#/corrida/<runId>` → the part of the state it stands for. Anything unknown is the start. */
export function parseRoute(hash: string): Partial<State> & Pick<State, 'place'> {
  const [section, id] = hash.replace(/^#\/?|\?.*$/g, '').split('/');
  if (section === 'corrida') {
    if (!id) return { place: 'racing' };
    const game = indexOf(racingArena, id);
    if (game >= 0) return { place: 'race', game };
  }
  if (section === 'orbitarium') {
    if (!id) return { place: 'orbitarium' };
    const author = indexOf(orbitArena, id);
    if (author >= 0) return { place: 'author', author };
  }
  if (section === 'pedidos') {
    if (!id) return { place: 'prompts' };
    if (promptKeys.includes(id)) return { place: 'prompts', prompt: id };
  }
  if (section === 'arquivo') return { place: 'archive' };
  return { place: 'home' };
}

export function formatRoute({ place, game, author, prompt }: State): string {
  switch (place) {
    case 'home':
      return '#/';
    case 'racing':
      return '#/corrida';
    case 'race':
      return `#/corrida/${racingArena[game]?.id}`;
    case 'orbitarium':
      return '#/orbitarium';
    case 'author':
      return `#/orbitarium/${orbitArena[author]?.id}`;
    case 'prompts':
      return `#/pedidos/${prompt}`;
    case 'archive':
      return '#/arquivo';
  }
}
