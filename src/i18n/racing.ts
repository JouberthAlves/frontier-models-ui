/** Texts of the stands (#/corrida). */
export const pt = {
  size: (length: string, climb: number) => `${length}, ${climb}\u00a0m\u00a0de\u00a0subida`,
  invented: 'Cada um inventou a sua pista',
  tracks: (games: number, track: string, model: string) => `Os traçados dos ${games} jogos, na mesma escala. Em destaque: ${track}, de ${model}.`,
  games: 'Jogos, uma fileira para cada um',
  zones: 'Trecho da volta',
  zoneNames: ['Orla', 'Falésia', 'Vila', 'Bosque'],
  photos: 'Ver as fotos',
  previous: 'Jogo anterior',
  following: 'Próximo jogo'
};

export const en: typeof pt = {
  size: (length, climb) => `${length}, ${climb}\u00a0m\u00a0of\u00a0climb`,
  invented: 'Each one invented its own track',
  tracks: (games, track, model) => `The circuits of the ${games} games at the same scale. Highlighted: ${track}, by ${model}.`,
  games: 'Games, one row for each',
  zones: 'Section of the lap',
  zoneNames: ['Shore', 'Cliff', 'Village', 'Woods'],
  photos: 'See the photos',
  previous: 'Previous game',
  following: 'Next game'
};
