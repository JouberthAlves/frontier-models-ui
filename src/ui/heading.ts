import { orbitArena, racingArena } from '../data/archive';
import { arenaTracks } from '../data/tracks';
import type { useI18n } from '../i18n/i18n';
import type { State } from '../state/store';

type I18n = ReturnType<typeof useI18n>;

/** Length and climb of a circuit: "3,48 km, 48 m de subida". */
export const trackSize = ({ t, number }: I18n, game: number) =>
  t.racing.size(`${number(arenaTracks[game].len / 1000, 2)} km`, arenaTracks[game].climb);

/** Name of the place, for the title of the page and of the browser tab. */
export function nameOf({ place, game, author }: State, { t }: I18n): string {
  if (place === 'race') return racingArena[game].model;
  if (place === 'author') return orbitArena[author].model;
  return t.places[place];
}
