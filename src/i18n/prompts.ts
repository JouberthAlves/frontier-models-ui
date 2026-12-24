/** Texts of the drawer (#/pedidos). */
export const pt = {
  original: 'Original em inglês',
  received: 'Quem recebeu',
  unknown: (names: string, several: boolean, version: string) =>
    `${names} ${several ? 'são anteriores' : 'é anterior'} ao ${version}. O arquivo não confirma o pedido${several ? ' de cada um' : ''}.`,
  whole: 'Ler o pedido inteiro',
  others: 'Outras versões',
  howLong: 'e o total de linhas',
  lines: (count: string) => `${count} linhas`,
  bring: (name: string) => `Trazer para a frente: ${name}`
};

export const en: typeof pt = {
  original: 'Original in English',
  received: 'Who received it',
  unknown: (names, several, version) => `${names} came before ${version}. The archive does not confirm the prompt${several ? ' of each one' : ''}.`,
  whole: 'Read the full prompt',
  others: 'Other versions',
  howLong: 'and their line counts',
  lines: count => `${count} lines`,
  bring: name => `Bring to the front: ${name}`
};
