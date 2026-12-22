import type { DomeEvent } from '../dome/types';
import { seekLap } from './lapSound';
import { electGame, go, openAuthor, openGame, setAuthor, setScene, setZone } from './store';

/** What the hand did in the dome becomes a choice of the store. `drag` and `live` are for the interface. */
export function onDomeEvent(event: DomeEvent) {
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
    case 'scene':
      return setScene(event.scene);
    case 'zone':
      return setZone(event.zone);
    case 'seek':
      return seekLap(event.fraction);
  }
}
