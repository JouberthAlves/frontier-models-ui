import { olderRuns, orbitArena, racingArena } from '../data/archive';
import { promptLabel } from '../data/prompts';
import { sceneName } from '../data/scenes';
import { arenaTracks } from '../data/tracks';
import type { useI18n } from '../i18n/i18n';
import type { State } from '../state/store';

type I18n = ReturnType<typeof useI18n>;

/** Length and climb of a circuit: "3,48 km, 48 m de subida". */
export const trackSize = ({ t, number }: I18n, game: number) =>
  t.racing.size(`${number(arenaTracks[game].len / 1000, 2)} km`, arenaTracks[game].climb);

/** Title and line of the place, also used for the browser tab. `live`: there is something to turn by hand. */
export function headingOf(state: State, i18n: I18n, live: boolean): { title: string; line: string } {
  const { t, list, lang } = i18n;
  const { place, game, author, other, older, scene } = state;
  switch (place) {
    case 'home':
      return { title: t.places.home, line: t.home.line(racingArena.length + orbitArena.length) };
    case 'racing':
      return { title: t.places.racing, line: t.racing.line(racingArena.length) };
    case 'race': {
      const { model, prompt } = racingArena[game];
      if (other !== null) {
        const second = racingArena[other];
        // An older prompt had no night and no cockpit: that game keeps showing its lap.
        const lacks = scene !== null && second.prompt && !second.scenes?.some(({ n }) => n === scene);
        const line = scene === null ? t.race.pair : `${sceneName(lang, scene)}.${lacks ? ` ${t.race.noNight(promptLabel(second.prompt ?? ''))}` : ''}`;
        return { title: list([model, second.model]), line };
      }
      return { title: model, line: `${arenaTracks[game].name}, ${trackSize(i18n, game)}.${prompt ? ` Racing\u00a0${promptLabel(prompt)}.` : ''}` };
    }
    case 'orbitarium':
      return { title: t.places.orbitarium, line: (live ? t.orbitarium.line : t.orbitarium.lineStill)(orbitArena.length) };
    case 'author': {
      const { model } = orbitArena[author];
      const body = t.author.bodyNames[state.body];
      const [name, line, drag] = other === null ? [model, t.author.line(body), t.author.drag] : [list([model, orbitArena[other].model]), t.author.pair(body), t.author.dragPair];
      return { title: name, line: live ? `${line} ${drag}` : line };
    }
    case 'prompts':
      return { title: t.places.prompts, line: t.prompts.line };
    case 'archive': {
      const run = olderRuns.find(({ key }) => key === older);
      const line = run ? t.archive.picked(`${run.model}${run.prompt ? ` ${promptLabel(run.prompt)}` : ''}`, t.places[run.benchmark]) : t.archive.line;
      return { title: t.places.archive, line };
    }
  }
}
