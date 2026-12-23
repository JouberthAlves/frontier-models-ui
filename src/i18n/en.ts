import * as archive from './archive';
import * as author from './author';
import * as orbitarium from './orbitarium';
import * as prompts from './prompts';
import * as race from './race';
import * as racing from './racing';
import type { Dict } from './pt';

const NUMBERS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const inWords = (n: number) => NUMBERS[n] ?? String(n);
const inDegrees = (angle: number) => `${angle} ${Math.abs(angle) === 1 ? 'degree' : 'degrees'}`;

export const en: Dict = {
  meta: {
    title: 'Frontier Models: racing games and solar systems made by AI',
    description: 'Racing games and interactive solar systems that AI models built from two prompts. Open, play and compare each project.'
  },
  places: { home: 'Frontier Models', racing: 'Racing', orbitarium: 'Orbitarium', prompts: 'Prompts', archive: 'Archive' },
  sections: 'Site sections',
  language: 'Language',
  back: 'Back to',
  newTab: '(opens in a new tab)',
  entry: {
    count: (arrived, total) => `${arrived} of ${total} images`
  },
  sliders: {
    globe: 'Turn the globe: author in front',
    rings: 'Turn the rings: position on the lap',
    at: (zone, photo, total) => `${zone}, photo ${photo} of ${total}`,
    light: 'Move the light around the table',
    sun: (around, height) => `${inDegrees(around)} around the table, ${inDegrees(height)} high`,
    planet: {
      earth: 'Turn planet Earth',
      moon: 'Turn the Moon',
      mars: 'Turn planet Mars',
      jupiter: 'Turn planet Jupiter',
      saturn: 'Turn planet Saturn'
    },
    degrees: (turn, tilt) => `${inDegrees(turn)}${tilt ? `, tilted ${inDegrees(tilt)}` : ''}`
  },
  home: {
    line: projects => `Two prompts, ${projects}\u00a0projects.`,
    racing: games => `${inWords(games)} games, one on each ring.`,
    orbitarium: authors => `${inWords(authors)} Solar Systems, one on each wedge.`,
    prompts: 'The text the models receive.',
    archive: 'Older versions and room for the next ones.',
    crank: 'Turn',
    crankLabel: 'Turn the crank',
    light: 'Drag the table to move the light'
  },
  racing: racing.en,
  race: race.en,
  orbitarium: orbitarium.en,
  author: author.en,
  actions: {
    open: 'Open',
    code: 'Code',
    record: 'Record',
    asked: 'What was asked',
    compare: 'Compare with…',
    compareWith: 'Compare with',
    compareOther: 'Compare with another…',
    closeList: 'Close the list',
    stop: 'Stop comparing'
  },
  prompts: prompts.en,
  archive: archive.en
};
