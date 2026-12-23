/** Texts of the old runs (#/arquivo). */
export const pt = {
  title: 'Projetos antigos',
  next: { racing: 'Corrida nova ganha um anel.', orbitarium: 'Orbitarium novo ganha um gomo.' },
  pick: (name: string, section: string) => `Ver de perto: ${name}, ${section}`,
  back: 'Devolver',
  backLabel: (name: string) => `Devolver à mesa: ${name}`
};

export const en: typeof pt = {
  title: 'Older projects',
  next: { racing: 'A new racing game gets a ring.', orbitarium: 'A new Orbitarium gets a slice.' },
  pick: (name, section) => `Look closer: ${name}, ${section}`,
  back: 'Put back',
  backLabel: name => `Put back on the table: ${name}`
};
