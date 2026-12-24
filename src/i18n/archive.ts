/** Texts of the runs outside the model (#/arquivo). */
export const pt = {
  title: 'Outros projetos',
  next: { racing: 'Cada jogo novo ganha um anel.', orbitarium: 'Cada Orbitarium novo ganha um gomo.' },
  /** In an upright window, where the title has no room: the two groups say it themselves. */
  piles: { racing: 'Outras corridas', orbitarium: 'Outros Orbitariums' },
  where: { racing: 'Jogos que não estão nos anéis.', orbitarium: 'Orbitariums que não estão no globo.' },
  /** After the name of a run whose prompt the archive does not know. It only says that it came before this one. */
  before: (version: string) => `antes do ${version}`,
  pick: (name: string, section: string) => `Ver de perto: ${name}, ${section}`,
  back: 'Devolver',
  backLabel: (name: string) => `Devolver à mesa: ${name}`
};

export const en: typeof pt = {
  title: 'Other projects',
  next: { racing: 'Each new game gets a ring.', orbitarium: 'Each new Orbitarium gets a wedge.' },
  piles: { racing: 'Other racing games', orbitarium: 'Other Orbitariums' },
  where: { racing: 'Games that are not on the rings.', orbitarium: 'Orbitariums that are not on the globe.' },
  before: version => `before ${version}`,
  pick: (name, section) => `Look closer: ${name}, ${section}`,
  back: 'Put back',
  backLabel: name => `Put back on the table: ${name}`
};
