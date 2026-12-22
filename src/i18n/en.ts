import type { Dict } from './pt';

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
  notice: {
    still: 'Still room: here the projections are photos. Everything works with the buttons.',
    calm: 'Reduced motion: the room changes scene without moving the camera.',
    close: 'Dismiss notice'
  },
  sliders: {
    globe: 'Spin the globe: projected author',
    rings: 'Spin the rings: position on the lap',
    at: (zone, photo, total) => `${zone}, photo ${photo} of ${total}`,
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
    hint: 'Spin the globe or the rings.',
    hintStill: 'Pick a game or an author.',
    seeEarth: 'See its Earth'
  },
  racing: {
    line: games => `${games} games at the same point of the lap.`,
    size: (length, climb) => `${length}, ${climb}\u00a0m\u00a0of\u00a0climb`,
    invented: 'Each one invented its own track.',
    tracks: (games, track, model) => `The circuits of the ${games} games at the same scale. Highlighted: ${track}, by ${model}.`,
    zones: 'Lap section',
    zoneNames: ['Shore', 'Cliff', 'Village', 'Woods'],
    above: 'Games above',
    below: 'Games below',
    next: 'Next game'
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
    lineStill: authors => `${authors} authors. Pick one from the list.`,
    authors: 'Globe authors',
    next: 'Next model'
  },
  author: {
    line: body => `${body}, in its Orbitarium.`,
    pair: body => `${body}: left half and right half.`,
    drag: 'Drag to turn it.',
    dragPair: 'Drag to turn both.',
    bodies: 'Projected body',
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
    choose: 'Projected prompt',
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
