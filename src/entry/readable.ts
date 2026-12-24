import data from '../data/archive.json';
import { currentRuns, escape, PATHS, TAGS, TEXTS, type PageLang } from './head';

// The projects as plain links, written into index.html by vite.config.ts: for whoever reads the page
// without JavaScript. It sits in #root, under the entry, and React replaces it.

type Benchmark = 'racing' | 'orbitarium';

function projects(lang: PageLang, benchmark: Benchmark, open: string) {
  const { places, actions } = TEXTS[lang];
  const items = currentRuns(benchmark).map(({ model, liveUrl, sourceUrl }) => {
    const name = escape(model);
    const link = (href: string | null, text: string) => (href ? ` <a href="${escape(href)}" aria-label="${text}: ${name}">${text}</a>` : '');
    return `<li>${name}${link(liveUrl, open)}${link(sourceUrl, actions.code)}</li>`;
  });
  return `<h2>${places[benchmark]}</h2>\n<ul>${items.join('\n')}</ul>`;
}

/** The prompt that each kind of project answers to today. */
function prompt(lang: PageLang, benchmark: Benchmark) {
  const { folder, currentPrompt, prompts } = data.benchmarks[benchmark];
  const path = prompts.find(({ key }) => key === currentPrompt)?.path;
  const version = /-(v[\d.]+)$/.exec(currentPrompt ?? '')?.[1].toUpperCase() ?? '';
  const href = `https://github.com/${data.repo}/blob/${data.commit.sha}/${folder}/${path}`;
  return path ? `<li><a href="${escape(href)}">${TEXTS[lang].places[benchmark]} ${version}</a></li>` : '';
}

export function readableHtml(lang: PageLang): string {
  const { home, meta, places, race, actions } = TEXTS[lang];
  const other = lang === 'pt' ? 'en' : 'pt';
  return `<main class="readable"><h1>${places.home}</h1>
<p>${home.line(currentRuns('racing').length + currentRuns('orbitarium').length)}</p>
<p>${escape(meta.description)}</p>
${projects(lang, 'racing', race.play)}
${projects(lang, 'orbitarium', actions.open)}
<h2>${places.prompts}</h2>
<ul>${prompt(lang, 'racing')}${prompt(lang, 'orbitarium')}</ul>
<p><a href="${PATHS[other]}" hreflang="${TAGS[other]}" lang="${TAGS[other]}">${TEXTS[other].meta.here}</a></p>
<p>${home.made}</p></main>`;
}
