// Every state of the site in which something is written, as steps an audit can walk: an address, and what is pressed there.
// The steps go by the structure of the page, so they are the same in both languages.
import { readFileSync } from 'node:fs';

const { runs, benchmarks } = JSON.parse(readFileSync(new URL('../../src/data/archive.json', import.meta.url), 'utf8'));
// The same order as src/data/archive.ts.
const arena = kind => runs.filter(({ benchmark, category }) => benchmark === kind && category === 'current').sort((a, b) => a.order - b.order).map(({ id }) => id);
const games = arena('racing');
const authors = arena('orbitarium');
const prompts = [benchmarks.racing.currentPrompt, benchmarks.orbitarium.currentPrompt];
const older = runs.filter(({ category }) => category !== 'current').sort((a, b) => Number(b.thumb ?? false) - Number(a.thumb ?? false));

const press = (selector, at = 0) => ({ press: selector, at });
const keys = (selector, key, times) => ({ keys: selector, key, times });
const hover = (selector, at = 0) => ({ hover: selector, at });
const LIST = press('.compare:not(.is-open) > .link');
const CLOSE = press('.compare__head .link');
const PLANET = 'main .slider.is-round';
const other = k => press('.compare.is-open .names [data-item]', k);
const body = k => press('.author__bodies [data-item]', k);

const state = (place, hash) => (name, ...steps) => ({ name: `${place}${name}`, place, hash, steps });
const home = state('home', '#/');
const racing = state('racing', '#/corrida');
const race = i => state('race', `#/corrida/${games[i]}`);
const orbitarium = state('orbitarium', '#/orbitarium');
const author = i => state('author', `#/orbitarium/${authors[i]}`);
const archive = state('archive', '#/arquivo');
const last = games.length - 1;

export const STATES = [
  home(''),
  ...[1, 2, 3].map(i => home(` hover ${i}`, hover('.home .menu a', i))),
  ...games.map((_, i) => racing(` ${i}`, press('.ledge', i))),
  racing(' tip', hover('.track')),
  ...games.map((_, i) => race(i)(` ${i}`)),
  ...[0, 7, 14].map(k => race(0)(` 0 scene ${k}`, press('.scenes [data-item]', k))),
  ...[0, 3, last].map(i => race(i)(` ${i} list`, LIST)),
  ...[0, 2, last].map(i => race(i)(` ${i} pair`, LIST, other((i + 3) % last), CLOSE)),
  race(1)(' 1 pair list', LIST, other(3)),
  ...authors.map((_, i) => orbitarium(` ${i}`, press('.orbitarium .names [data-item]', i))),
  ...authors.map((_, i) => author(i)(` ${i}`)),
  ...authors.map((_, i) => author(i)(` ${i} saturn`, body(4))),
  ...[1, 2, 3].map(k => author(k)(` ${k} body ${k}`, body(k))),
  author(0)(' 0 turned', keys(PLANET, 'ArrowRight', 3)),
  author(2)(' 2 saturn turned', body(4), keys(PLANET, 'ArrowDown', 4)),
  author(1)(' 1 list', LIST),
  ...[0, 3].map(i => author(i)(` ${i} pair`, LIST, other(i ? 0 : 4), CLOSE)),
  author(1)(' 1 saturn pair', body(4), LIST, other(3), CLOSE),
  author(4)(' 4 pair list', LIST, other(1)),
  ...prompts.map((key, i) => state('prompts', `#/pedidos/${key}`)(` ${i}`)),
  ...prompts.map((key, i) => state('prompts', `#/pedidos/${key}`)(` ${i} end`, { scroll: '.sheet[data-front="true"] .sheet__body' })),
  archive(''),
  archive(' next', { wheel: 1 }),
  archive(' other', press('.pile__other')),
  ...older.map((_, i) => archive(` pick ${i}`, press(`[data-older="${i}"]`)))
];
