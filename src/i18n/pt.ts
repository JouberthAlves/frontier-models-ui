const NUMBERS = ['Zero', 'Um', 'Dois', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete', 'Oito', 'Nove', 'Dez', 'Onze', 'Doze'];
const inWords = (n: number) => NUMBERS[n] ?? String(n);
const inDegrees = (angle: number) => `${angle} ${Math.abs(angle) === 1 ? 'grau' : 'graus'}`;

export const pt = {
  meta: {
    title: 'Frontier Models: jogos de corrida e sistemas solares feitos por IA',
    description:
      'Jogos de corrida e sistemas solares interativos que modelos de IA fizeram a partir de dois pedidos. Abra, jogue e compare cada projeto.'
  },
  places: { home: 'Frontier Models', racing: 'Corrida', orbitarium: 'Orbitarium', prompts: 'Pedidos', archive: 'Arquivo' },
  sections: 'Partes do site',
  controls: 'Comandos do projeto',
  language: 'Idioma',
  back: 'Voltar para',
  newTab: '(abre em nova aba)',
  entry: {
    count: (arrived: number, total: number) => `${arrived} de ${total} imagens`
  },
  sliders: {
    globe: 'Girar o globo: autor da frente',
    rings: 'Girar os anéis: posição na volta',
    at: (zone: string, photo: number, total: number) => `${zone}, foto ${photo} de ${total}`,
    light: 'Mover a luz em volta da mesa',
    sun: (around: number, height: number) => `${inDegrees(around)} em volta da mesa, ${inDegrees(height)} de altura`,
    planet: {
      earth: 'Girar o planeta Terra',
      moon: 'Girar a Lua',
      mars: 'Girar o planeta Marte',
      jupiter: 'Girar o planeta Júpiter',
      saturn: 'Girar o planeta Saturno'
    },
    degrees: (turn: number, tilt: number) => `${inDegrees(turn)}${tilt ? `, inclinação de ${inDegrees(tilt)}` : ''}`
  },
  home: {
    line: (projects: number) => `Dois pedidos, ${projects}\u00a0projetos.`,
    racing: (games: number) => `${inWords(games)} jogos, um em cada anel.`,
    orbitarium: (authors: number) => `${inWords(authors)} Sistemas Solares, um em cada gomo.`,
    prompts: 'O texto que os modelos recebem.',
    archive: 'As versões antigas e o lugar das próximas.',
    crank: 'Gire',
    crankLabel: 'Gire a manivela',
    light: 'Arraste a mesa para mover a luz'
  },
  racing: {
    line: (games: number) => `${games} jogos no mesmo trecho da volta.`,
    size: (length: string, climb: number) => `${length}, ${climb}\u00a0m\u00a0de\u00a0subida`,
    invented: 'Cada um inventou a sua pista',
    tracks: (games: number, track: string, model: string) => `Os traçados dos ${games} jogos, na mesma escala. Em destaque: ${track}, de ${model}.`,
    zones: 'Trecho da volta',
    zoneNames: ['Orla', 'Falésia', 'Vila', 'Bosque'],
    previous: 'Jogo anterior',
    following: 'Próximo jogo',
    next: 'Lugar do próximo jogo'
  },
  race: {
    pair: 'No mesmo trecho da volta.',
    play: 'Jogar',
    listen: 'Ouvir a volta',
    pause: 'Pausar o som',
    scenes: 'Cenas',
    lap: 'Ver a volta',
    scene: 'Cena',
    previous: 'Cena anterior',
    following: 'Próxima cena',
    day: 'Fim da tarde',
    night: 'Noite e cockpit',
    noNight: (version: string) => `O pedido ${version} não tinha noite nem cockpit.`
  },
  orbitarium: {
    line: (authors: number) => `${authors} autores. Gire o globo para trocar.`,
    authors: 'Autores do globo',
    next: 'Próximo modelo'
  },
  author: {
    line: (body: string) => `${body}, no Orbitarium dele.`,
    pair: (body: string) => `${body}: metade esquerda e metade direita.`,
    drag: 'Arraste para girar.',
    dragPair: 'Arraste para girar as duas.',
    bodies: 'Astro no globo',
    bodyNames: { earth: 'Terra', moon: 'Lua', mars: 'Marte', jupiter: 'Júpiter', saturn: 'Saturno' }
  },
  actions: {
    open: 'Abrir',
    code: 'Código',
    record: 'Registro',
    asked: 'O que foi pedido',
    compare: 'Comparar com…',
    stop: 'Parar de comparar'
  },
  prompts: {
    line: 'O texto que os modelos recebem.',
    choose: 'Pedido no papel',
    original: 'No original:',
    received: (names: string, several: boolean, version: string) => `${names} ${several ? 'receberam' : 'recebeu'} o ${version}.`,
    generation: (projects: number) => `Os ${projects} Orbitariums de hoje são da geração do V2. O arquivo não confirma o pedido exato de cada um.`,
    whole: 'Ler o pedido inteiro',
    others: 'Outras versões',
    lines: (count: string) => `${count} linhas`,
    waiting: 'aprovado, ainda sem execução'
  },
  archive: {
    line: 'Os projetos de hoje, os antigos e o lugar dos próximos.',
    older: 'Antigos',
    picked: (name: string, section: string) => `${name}, ${section}, execução antiga.`
  }
};

export type Dict = typeof pt;
