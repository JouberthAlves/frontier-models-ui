/** Texts of the runs outside the model (#/arquivo). */
export const pt = {
  title: 'Outros projetos',
  next: { racing: 'Cada jogo novo ganha um anel.', orbitarium: 'Cada Orbitarium novo ganha um gomo.' },
  pick: (name: string, section: string) => `Ver de perto: ${name}, ${section}`,
  back: 'Devolver',
  backLabel: (name: string) => `Devolver à mesa: ${name}`
};

export const en: typeof pt = {
  title: 'Other projects',
  next: { racing: 'Each new game gets a ring.', orbitarium: 'Each new Orbitarium gets a wedge.' },
  pick: (name, section) => `Look closer: ${name}, ${section}`,
  back: 'Put back',
  backLabel: name => `Put back on the table: ${name}`
};
