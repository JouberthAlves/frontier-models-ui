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
  controls: 'Project controls',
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
  racing: {
    line: games => `${games} games at the same point of the lap.`,
    size: (length, climb) => `${length}, ${climb}\u00a0m\u00a0of\u00a0climb`,
    invented: 'Each one invented its own track',
    tracks: (games, track, model) => `The circuits of the ${games} games at the same scale. Highlighted: ${track}, by ${model}.`,
    zones: 'Lap section',
    zoneNames: ['Shore', 'Cliff', 'Village', 'Woods'],
    previous: 'Previous game',
    following: 'Next game',
    next: 'Room for the next game'
  },
  race: {
    pair: 'At the same point of the lap.',
    play: 'Play',
    listen: 'Hear the lap',
    pause: 'Pause sound',
    scenes: 'Scenes',
    lap: 'See the lap',
    scene: 'Scene',
    previous: 'Previous scene',
    following: 'Next scene',
    day: 'Golden hour',
    night: 'Night and cockpit',
    noNight: version => `Prompt ${version} had no night or cockpit.`
  },
  orbitarium: {
    line: authors => `${authors} authors. Spin the globe to switch.`,
    authors: 'Globe authors',
    next: 'Next model'
  },
  author: {
    line: body => `${body}, in its Orbitarium.`,
    pair: body => `${body}: left half and right half.`,
    drag: 'Drag to turn it.',
    dragPair: 'Drag to turn both.',
    bodies: 'Body on the globe',
    bodyNames: { earth: 'Earth', moon: 'Moon', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn' }
  },
  actions: {
    open: 'Open',
    code: 'Code',
    record: 'Record',
    asked: 'What was asked',
    compare: 'Compare with…',
    stop: 'Stop comparing'
  },
  prompts: {
    line: 'The text the models receive.',
    choose: 'Prompt on the paper',
    original: 'Original:',
    received: (names, _several, version) => `${names} received ${version}.`,
    generation: projects => `The ${projects} current Orbitariums belong to the V2 generation. The archive does not confirm the exact prompt of each one.`,
    whole: 'Read the full prompt',
    others: 'Other versions',
    lines: count => `${count} lines`,
    waiting: 'approved, no runs yet'
  },
  archive: {
    line: 'Current projects, older ones and room for the next.',
    older: 'Older',
    picked: (name, section) => `${name}, ${section}, older run.`
  }
};
