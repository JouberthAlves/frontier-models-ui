import data from '../data/archive.json';

// The projects as plain links, written into index.html by vite.config.ts: for whoever reads the page
// without JavaScript. It sits in #root, under the plate, and React replaces it.

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const current = data.runs.filter(run => run.category === 'current');

function section(benchmark: string, title: string, open: string) {
  const items = current
    .filter(run => run.benchmark === benchmark)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map(({ model, liveUrl, sourceUrl }) => {
      const name = escape(model);
      const link = (href: string | null, text: string) => (href ? ` <a href="${escape(href)}" aria-label="${text} ${name}">${text}</a>` : '');
      return `<li>${name}${link(liveUrl, open)}${link(sourceUrl, 'Código')}</li>`;
    });
  return `<h2>${title}</h2><ul>${items.join('')}</ul>`;
}

export const readableHtml = `<main class="readable"><h1>Frontier Models</h1>
<p>Dois pedidos, ${current.length} projetos: jogos de corrida e sistemas solares feitos por modelos de IA.</p>
${section('racing', 'Corrida', 'Jogar')}
${section('orbitarium', 'Orbitarium', 'Abrir')}</main>`;
