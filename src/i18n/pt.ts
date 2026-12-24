// The texts of the site in Portuguese: here what every place shares, and each place in its own file, in both languages.
import * as archive from './archive';
import * as author from './author';
import * as guide from './guide';
import * as orbitarium from './orbitarium';
import * as prompts from './prompts';
import * as race from './race';
import * as racing from './racing';

const NUMBERS = ['Zero', 'Um', 'Dois', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete', 'Oito', 'Nove', 'Dez', 'Onze', 'Doze'];
const inWords = (n: number) => NUMBERS[n] ?? String(n);
const inDegrees = (angle: number) => `${angle} ${Math.abs(angle) === 1 ? 'grau' : 'graus'}`;

export const pt = {
  meta: {
    title: 'Frontier Models: jogos de corrida e sistemas solares feitos por IA',
    description:
      'Jogos de corrida e sistemas solares interativos que modelos de IA fizeram a partir de dois pedidos. Abra, jogue e compare cada projeto.',
    image: (wedges: number, rings: number) =>
      `Maquete sobre uma mesa laranja: um globo de ${wedges} gomos, ${rings} anéis de fotos e uma manivela de pega vermelha.`,
    here: 'Em português'
  },
  places: { home: 'Frontier Models', racing: 'Corrida', orbitarium: 'Orbitarium', prompts: 'Pedidos', archive: 'Arquivo' },
  sections: 'Partes do site',
  language: 'Idioma',
  back: 'Voltar para',
  newTab: '(abre em nova aba)',
  entry: {
    count: (arrived: number, total: number) => `${arrived} de ${total} imagens`
  },
  notice: {
    still: 'Estas são fotos. Com a aceleração gráfica do navegador ligada, a maquete se mexe.',
    stopped: 'O 3D parou. Recarregue a página para a maquete voltar a se mexer.',
    reduced: 'O seu sistema pede menos movimento, então a maquete não gira sozinha.',
    close: 'Fechar o aviso'
  },
  sliders: {
    globe: 'Girar o globo: modelo de IA da frente',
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
    made: 'Esta página foi feita com Opus 5.6 extra.',
    racing: (games: number) => `${inWords(games)} jogos de corrida feitos por IA, um em cada anel.`,
    orbitarium: (authors: number) => `${inWords(authors)} Sistemas Solares feitos por IA, um em cada gomo.`,
    prompts: 'O que foi pedido aos modelos de IA.',
    archive: 'Os projetos que não estão no globo nem nos anéis.',
    crank: 'Gire',
    crankLabel: 'Gire a manivela'
  },
  racing: racing.pt,
  race: race.pt,
  orbitarium: orbitarium.pt,
  author: author.pt,
  actions: {
    open: 'Abrir',
    code: 'Código',
    record: 'Registro',
    asked: 'O que foi pedido',
    compare: 'Comparar com…',
    compareWith: 'Comparar com',
    compareOther: 'Comparar com outro…',
    closeList: 'Fechar a lista',
    stop: 'Parar de comparar'
  },
  prompts: prompts.pt,
  archive: archive.pt,
  guide: guide.pt
};

export type Dict = typeof pt;
