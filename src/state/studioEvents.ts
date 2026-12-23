import type { StudioEvent } from '../studio/types';
import { seekLap } from './lapSound';
import { electGame, go, openAuthor, openGame, setAuthor, setZone } from './store';

/** What the hand did on the model becomes a choice of the store. `drag`, `hover` and `live` are for the page. */
export function onStudioEvent(event: StudioEvent) {
  switch (event.type) {
    case 'go':
      return go(event.place);
    case 'open-game':
      return openGame(event.game);
    case 'open-author':
      return openAuthor(event.author);
    case 'elect':
      return electGame(event.game);
    case 'author':
      return setAuthor(event.author);
    case 'zone':
      return setZone(event.zone);
    case 'seek':
      return seekLap(event.fraction);
  }
}
