/** Texts of the drawer (#/pedidos). */
export const pt = {
  original: 'Original em inglês',
  received: 'Quem recebeu',
  generation: (names: string, several: boolean) =>
    `${names} ${several ? 'são' : 'é'} da geração do V2. O arquivo não confirma o pedido exato${several ? ' de cada um' : ''}.`,
  whole: 'Ler o pedido inteiro',
  others: 'Outras versões',
  howLong: 'e o total de linhas',
  lines: (count: string) => `${count} linhas`,
  bring: (name: string) => `Trazer para a frente: ${name}`
};

export const en: typeof pt = {
  original: 'Original in English',
  received: 'Who received it',
  generation: (names, several) =>
    `${names} ${several ? 'belong' : 'belongs'} to the V2 generation. The archive does not confirm the exact prompt${several ? ' of each one' : ''}.`,
  whole: 'Read the full prompt',
  others: 'Other versions',
  howLong: 'and their line counts',
  lines: count => `${count} lines`,
  bring: name => `Bring to the front: ${name}`
};
